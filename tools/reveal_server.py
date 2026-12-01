#!/usr/bin/env python3
"""
Унифицированный локальный мост MOSSAD (v1):
- Подключается в read-only режиме к единой базе медиатеки (media_library.db) через MediaLibraryAdapter.
- Если файл перенесён/переименован — находит его по (size_bytes + fast_hash_64k) или имени.
- Слушает http://127.0.0.1:5998 (без внешних зависимостей, только stdlib).
"""
import hashlib
import json
import os
import sqlite3
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST = "127.0.0.1"
PORT = 5998
API_VERSION = 1
FAST_HASH_BYTES = 65536
SIZE_TOLERANCE_BYTES = 65536
VIDEO_EXTS = {".mp4", ".webm", ".mov", ".mkv", ".avi", ".m4v"}
DEFAULT_MEDIA_DB = Path(os.environ.get("MOSSAD_MEDIA_DB", r"C:\Library\AI_Media_Library\media_library.db"))
FAST_HASH_CACHE_FILE = Path(__file__).with_name("fast_hash_cache.json")


def _infer_media_type(filename_or_path: str) -> str:
    return "video" if Path(filename_or_path or "").suffix.lower() in VIDEO_EXTS else "photo"


def _sizes_compatible(target_sizes: list[int], cand_size: int) -> bool:
    if not target_sizes or not cand_size or cand_size <= 0:
        return True
    return any(abs(int(s) - int(cand_size)) <= SIZE_TOLERANCE_BYTES for s in target_sizes if s and int(s) > 0)


def compute_fast_hash_64k(file_path: Path) -> str:
    """Считает SHA-256 первых 64 КБ файла (совпадает с resolveMediaMeta в MOSSAD)."""
    try:
        with open(file_path, "rb") as f:
            chunk = f.read(FAST_HASH_BYTES)
        return hashlib.sha256(chunk).hexdigest()
    except Exception:
        return ""


def get_downloads_dir() -> Path:
    """Возвращает актуальную папку «Загрузки» (с учётом переноса в реестре Windows)."""
    if os.name == "nt":
        try:
            import winreg
            key_path = r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders"
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, key_path) as key:
                val, _ = winreg.QueryValueEx(key, "{374DE290-123F-4565-9164-39C4925E467B}")
                expanded = os.path.expandvars(val)
                p = Path(expanded)
                if p.is_dir():
                    return p
        except Exception:
            pass
    return Path.home() / "Downloads"


class MediaLibraryAdapter:
    """Изолированный read-only адаптер к единой БД медиатеки (media_library.db)."""

    def __init__(self, db_path: Path = DEFAULT_MEDIA_DB, cache_path: Path = FAST_HASH_CACHE_FILE):
        self.db_path = db_path
        self.cache_path = cache_path
        self._lock = threading.Lock()
        self._hash_index: dict[str, dict] = {}
        self._load_disk_cache()

    def _load_disk_cache(self):
        if not self.cache_path.is_file():
            return
        try:
            data = json.loads(self.cache_path.read_text(encoding="utf-8"))
            if not isinstance(data, dict):
                return
            idx = {}
            for full_path, entry in data.items():
                if not isinstance(entry, list) or len(entry) < 5:
                    continue
                h = str(entry[2] or "").lower()
                if h:
                    idx[h] = {
                        "full_path": full_path,
                        "filename": entry[3] or Path(full_path).name,
                        "size_bytes": entry[1] or 0,
                        "date": entry[4] or "",
                    }
            with self._lock:
                self._hash_index = idx
        except Exception:
            pass

    def warm_fast_hash_index(self):
        """Фоновый прогрев fast_hash_64k по всем живым файлам media_library.db."""
        conn = self._connect()
        if not conn:
            return
        try:
            cols = self._get_columns(conn)
            if not {"full_path", "filename"}.issubset(cols):
                return
            not_deleted = "AND COALESCE(is_deleted, 0) = 0" if "is_deleted" in cols else ""
            mod_col = "modified_at" if "modified_at" in cols else "''"
            date_col = "created_at" if "created_at" in cols else ("indexed_at" if "indexed_at" in cols else "''")
            size_col = "size_bytes" if "size_bytes" in cols else "0"

            disk_cache: dict[str, list] = {}
            if self.cache_path.is_file():
                try:
                    loaded = json.loads(self.cache_path.read_text(encoding="utf-8"))
                    if isinstance(loaded, dict):
                        disk_cache = loaded
                except Exception:
                    disk_cache = {}

            new_cache: dict[str, list] = {}
            new_index: dict[str, dict] = {}
            changed = False

            sql = f"SELECT full_path, filename, {size_col}, {mod_col}, {date_col} FROM media_files WHERE 1=1 {not_deleted}"
            for full_path, fname, sz, mod_at, dt in conn.execute(sql):
                mod_key = str(mod_at or "")
                cached = disk_cache.get(full_path)
                h = ""
                if isinstance(cached, list) and len(cached) >= 5 and cached[0] == mod_key and cached[2]:
                    h = str(cached[2]).lower()
                else:
                    p = Path(full_path)
                    if p.is_file():
                        h = compute_fast_hash_64k(p).lower()
                        changed = True
                if h:
                    rec_arr = [mod_key, sz or 0, h, fname or Path(full_path).name, str(dt or "")]
                    new_cache[full_path] = rec_arr
                    new_index[h] = {
                        "full_path": full_path,
                        "filename": rec_arr[3],
                        "size_bytes": rec_arr[1],
                        "date": rec_arr[4],
                    }
            with self._lock:
                self._hash_index = new_index
            if changed or len(new_cache) != len(disk_cache):
                self.cache_path.write_text(json.dumps(new_cache, ensure_ascii=False), encoding="utf-8")
        except Exception:
            pass
        finally:
            try:
                conn.close()
            except Exception:
                pass

    def is_available(self) -> bool:
        return self.db_path.is_file()

    def _connect(self) -> sqlite3.Connection | None:
        if not self.is_available():
            return None
        try:
            return sqlite3.connect(f"file:{self.db_path}?mode=ro", uri=True, timeout=2.0)
        except Exception:
            return None

    def _get_columns(self, conn: sqlite3.Connection) -> set[str]:
        try:
            return {r[1] for r in conn.execute("PRAGMA table_info(media_files)")}
        except Exception:
            return set()

    def find_match(self, *, filename: str = "", hashes: list[str] | None = None, sizes: list[int] | None = None, media_type: str = "") -> tuple[dict | None, dict | None]:
        """Возвращает (alive_record, deleted_record)."""
        clean_hashes = [h.lower() for h in (hashes or []) if h]
        clean_sizes = [int(s) for s in (sizes or []) if s and int(s) > 0]
        deleted_candidate = None

        # 0. Мгновенный O(1) поиск по прогретому fast_hash_64k индексу
        if clean_hashes:
            with self._lock:
                for h in clean_hashes:
                    hit = self._hash_index.get(h)
                    if not hit:
                        continue
                    if media_type and _infer_media_type(hit["filename"]) != media_type:
                        continue
                    if not _sizes_compatible(clean_sizes, hit.get("size_bytes") or 0):
                        continue
                    if Path(hit["full_path"]).is_file():
                        return hit, None
                    deleted_candidate = hit

        conn = self._connect()
        if not conn:
            return None, deleted_candidate
        try:
            cols = self._get_columns(conn)
            if not {"full_path", "filename"}.issubset(cols):
                return None, deleted_candidate

            has_deleted_col = "is_deleted" in cols
            date_col = "created_at" if "created_at" in cols else ("indexed_at" if "indexed_at" in cols else "''")
            size_col = "size_bytes" if "size_bytes" in cols else "0"
            del_col = "COALESCE(is_deleted, 0)" if has_deleted_col else "0"

            # 1. Быстрый поиск по точному размеру + сверка 64 КБ хэша на диске
            if clean_sizes and "size_bytes" in cols:
                placeholders = ",".join("?" for _ in clean_sizes)
                sql = (
                    f"SELECT full_path, filename, {size_col}, {date_col}, {del_col} "
                    f"FROM media_files WHERE size_bytes IN ({placeholders}) LIMIT 50"
                )
                for full_path, fname, sz, dt, is_del in conn.execute(sql, clean_sizes):
                    if media_type and _infer_media_type(fname or full_path) != media_type:
                        continue
                    p = Path(full_path)
                    if not is_del and p.is_file():
                        if not clean_hashes or compute_fast_hash_64k(p) in clean_hashes:
                            return {
                                "full_path": str(p),
                                "filename": fname or p.name,
                                "size_bytes": sz or 0,
                                "date": str(dt or ""),
                            }, None
                    elif not deleted_candidate:
                        deleted_candidate = {
                            "full_path": str(p),
                            "filename": fname or p.name,
                            "size_bytes": sz or 0,
                            "date": str(dt or ""),
                        }

            # 2. Фоллбек по имени файла в библиотеке
            if filename:
                clean_name = Path(filename).name
                sql = (
                    f"SELECT full_path, filename, {size_col}, {date_col}, {del_col} "
                    f"FROM media_files WHERE filename = ? LIMIT 10"
                )
                for full_path, fname, sz, dt, is_del in conn.execute(sql, (clean_name,)):
                    if not _sizes_compatible(clean_sizes, sz or 0):
                        continue
                    p = Path(full_path)
                    if not is_del and p.is_file():
                        return {
                            "full_path": str(p),
                            "filename": fname or p.name,
                            "size_bytes": sz or 0,
                            "date": str(dt or ""),
                        }, None
                    elif not deleted_candidate:
                        deleted_candidate = {
                            "full_path": str(p),
                            "filename": fname or p.name,
                            "size_bytes": sz or 0,
                            "date": str(dt or ""),
                        }
        except Exception:
            return None, deleted_candidate
        finally:
            try:
                conn.close()
            except Exception:
                pass
        return None, deleted_candidate


ADAPTER = MediaLibraryAdapter()


def find_in_downloads(downloads_dir: Path, filename: str = "", hashes: list[str] | None = None, sizes: list[int] | None = None) -> Path | None:
    """Ищет файл в Downloads (до глубины 4) по имени, а затем по размеру + 64 КБ хэшу."""
    if not downloads_dir.is_dir():
        return None
    max_depth = 4
    base_parts = len(downloads_dir.parts)

    if filename:
        clean_name = Path(filename).name
        direct = downloads_dir / clean_name
        if direct.is_file():
            return direct
        for root, dirs, files in os.walk(downloads_dir):
            if len(Path(root).parts) - base_parts >= max_depth:
                dirs[:] = []
            if clean_name in files:
                return Path(root) / clean_name

    clean_hashes = [h.lower() for h in (hashes or []) if h]
    clean_sizes = {int(s) for s in (sizes or []) if s and int(s) > 0}
    if clean_sizes:
        for root, dirs, files in os.walk(downloads_dir):
            if len(Path(root).parts) - base_parts >= max_depth:
                dirs[:] = []
            for f in files:
                fp = Path(root) / f
                try:
                    if fp.stat().st_size in clean_sizes:
                        if not clean_hashes or compute_fast_hash_64k(fp) in clean_hashes:
                            return fp
                except OSError:
                    continue
    return None


def resolve_media_record(payload: dict) -> tuple[str | None, dict | None, bool]:
    explicit_path = str(payload.get("path") or "").strip()
    if explicit_path:
        ep = Path(explicit_path)
        if ep.is_file():
            return "explicit", {
                "full_path": str(ep),
                "filename": ep.name,
                "size_bytes": ep.stat().st_size,
                "date": "",
            }, False

    filename = str(payload.get("filename") or "").strip()
    hashes = [str(payload.get("hash") or "").strip(), str(payload.get("diskHash") or "").strip()]
    sizes = [payload.get("size") or 0, payload.get("diskSize") or 0]
    media_type = str(payload.get("mediaType") or "").strip().lower()

    rec, deleted_rec = ADAPTER.find_match(filename=filename, hashes=hashes, sizes=sizes, media_type=media_type)
    if rec:
        return "media_library", rec, False

    dl_file = find_in_downloads(get_downloads_dir(), filename=filename, hashes=hashes, sizes=sizes)
    if dl_file and dl_file.is_file():
        return "downloads", {
            "full_path": str(dl_file),
            "filename": dl_file.name,
            "size_bytes": dl_file.stat().st_size,
            "date": "",
        }, False

    if deleted_rec:
        return "media_library_deleted", deleted_rec, True
    return None, None, False


def ensure_downloads_subfolder(subfolder: str) -> dict:
    sub = str(subfolder or "").strip().replace("\\", "/").strip("/")
    if not sub:
        return {"ok": False, "error": "Пустое имя папки"}
    if ":" in sub or sub.startswith("/") or ".." in sub.split("/"):
        return {"ok": False, "error": "Браузер разрешает подпапки только внутри «Загрузок» (без диска и ..)"}
    if any(ch in sub for ch in '<>:"|?*'):
        return {"ok": False, "error": "Недопустимые символы в имени папки"}
    target = get_downloads_dir() / sub
    try:
        existed = target.is_dir()
        target.mkdir(parents=True, exist_ok=True)
        return {"ok": True, "created": not existed, "path": str(target)}
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def reveal_in_explorer(payload: dict) -> dict:
    source, rec, _ = resolve_media_record(payload)
    if rec and rec.get("full_path"):
        found = Path(rec["full_path"])
        if found.exists():
            if os.name == "nt":
                subprocess.Popen(["explorer", "/select,", str(found)])
            return {"ok": True, "found": True, "source": source, "path": str(found)}
    downloads_dir = get_downloads_dir()
    if os.name == "nt" and downloads_dir.exists():
        subprocess.Popen(["explorer", str(downloads_dir)])
    return {"ok": True, "found": False, "source": None, "path": str(downloads_dir)}


def open_file_native(payload: dict) -> dict:
    source, rec, _ = resolve_media_record(payload)
    if rec and rec.get("full_path"):
        found = Path(rec["full_path"])
        if found.is_file():
            if os.name == "nt":
                os.startfile(str(found))
            elif os.uname().sysname == "Darwin":
                subprocess.Popen(["open", str(found)])
            else:
                subprocess.Popen(["xdg-open", str(found)])
            return {"ok": True, "found": True, "source": source, "path": str(found)}
    return {"ok": False, "found": False, "error": "Файл не найден на диске"}


class RevealHandler(BaseHTTPRequestHandler):
    def _send_json(self, code: int, data: dict):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self._send_json(204, {})

    def do_GET(self):
        if self.path == "/api/ping":
            self._send_json(200, {
                "ok": True,
                "version": API_VERSION,
                "service": "mossad-reveal",
                "db_available": ADAPTER.is_available(),
            })
        else:
            self._send_json(404, {"ok": False, "error": "not_found"})

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", "0") or 0)
            raw = self.rfile.read(length) if length > 0 else b"{}"
            payload = json.loads(raw.decode("utf-8") or "{}")
        except Exception as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})
            return

        try:
            if self.path == "/api/reveal_file":
                self._send_json(200, reveal_in_explorer(payload))
            elif self.path == "/api/open_file":
                res = open_file_native(payload)
                self._send_json(200 if res.get("ok") else 404, res)
            elif self.path == "/api/ensure_folder":
                res = ensure_downloads_subfolder(payload.get("subfolder") or "")
                self._send_json(200 if res.get("ok") else 400, res)
            elif self.path == "/api/check_media":
                source, rec, deleted_on_disk = resolve_media_record(payload)
                self._send_json(200, {
                    "ok": True,
                    "version": API_VERSION,
                    "found": bool(rec) and not deleted_on_disk,
                    "deleted_on_disk": deleted_on_disk,
                    "source": source,
                    "record": rec,
                })
            else:
                self._send_json(404, {"ok": False, "error": "not_found"})
        except Exception as exc:
            self._send_json(500, {"ok": False, "error": str(exc)})

    def log_message(self, format, *args):
        pass


if __name__ == "__main__":
    if ADAPTER.is_available():
        threading.Thread(target=ADAPTER.warm_fast_hash_index, daemon=True).start()
    server = ThreadingHTTPServer((HOST, PORT), RevealHandler)
    print(f"[MOSSAD Reveal v{API_VERSION}] Listening on http://{HOST}:{PORT} (DB: {ADAPTER.is_available()})")
    server.serve_forever()
