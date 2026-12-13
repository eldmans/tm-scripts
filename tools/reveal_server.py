#!/usr/bin/env python3
"""
Унифицированный локальный мост MOSSAD (v1):
- Подключается в read-only режиме к единой базе медиатеки (media_library.db) через MediaLibraryAdapter.
- Если файл перенесён/переименован — находит его по (size_bytes + fast_hash_64k) или имени.
- Слушает http://127.0.0.1:5998 (без внешних зависимостей, только stdlib).
"""
import base64
import hashlib
import io
import json
import os
import sqlite3
import subprocess
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

try:
    from PIL import Image as _PILImage
except Exception:
    _PILImage = None

try:
    import imagehash as _imagehash
except Exception:
    _imagehash = None

try:
    import cv2 as _cv2
except Exception:
    _cv2 = None

HOST = "127.0.0.1"
PORT = 5998
API_VERSION = 2
FAST_HASH_BYTES = 65536
SIZE_TOLERANCE_BYTES = 65536
VIDEO_EXTS = {".mp4", ".webm", ".mov", ".mkv", ".avi", ".m4v"}
PHOTO_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".jfif"}
ALL_MEDIA_EXTS = VIDEO_EXTS | PHOTO_EXTS
DEFAULT_MEDIA_DB = Path(os.environ.get("MOSSAD_MEDIA_DB", r"C:\Library\AI_Media_Library\media_library.db"))
CHARACTERS_TXT = Path(os.environ.get("MOSSAD_CHARACTERS_TXT", r"C:\AI\Order\characters.txt"))
FAST_HASH_CACHE_FILE = Path(__file__).with_name("fast_hash_cache.json")
DEEP_INDEX_DB = Path(__file__).with_name("deep_phash_index.sqlite")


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


DEFAULT_DOWNLOADAI_DIR = Path(os.environ.get("MOSSAD_DOWNLOADS_DIR", r"C:\Library\AI\DownloadAI"))


def _get_system_downloads_dir() -> Path:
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


def get_downloads_dir() -> Path:
    """Возвращает основную папку загрузок браузера (C:\\Library\\AI\\DownloadAI, если есть, иначе системные Загрузки)."""
    if DEFAULT_DOWNLOADAI_DIR.is_dir():
        return DEFAULT_DOWNLOADAI_DIR
    return _get_system_downloads_dir()


def get_download_roots() -> list[Path]:
    """Все корни загрузок для поиска и индексирования (DownloadAI + системные Downloads)."""
    roots: list[Path] = []
    seen: set[str] = set()
    for p in (DEFAULT_DOWNLOADAI_DIR, _get_system_downloads_dir()):
        if p.is_dir():
            k = str(p.resolve()).lower()
            if k not in seen:
                seen.add(k)
                roots.append(p)
    return roots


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

    for dl_root in get_download_roots():
        dl_file = find_in_downloads(dl_root, filename=filename, hashes=hashes, sizes=sizes)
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


def list_downloads_subfolders(prefix: str = "") -> dict:
    """Возвращает реальные подпапки внутри папки Downloads для автодополнения и навигации."""
    dl = get_downloads_dir()
    if not dl.is_dir():
        return {"ok": False, "error": "Downloads dir not found", "folders": [], "base": ""}

    raw = str(prefix or "").replace("/", "\\").lstrip("\\")
    if ":" in raw or ".." in raw.split("\\"):
        return {"ok": False, "error": "Invalid path", "folders": [], "base": ""}

    if raw.endswith("\\"):
        base_rel = raw.rstrip("\\")
    elif "\\" in raw:
        base_rel = raw.rsplit("\\", 1)[0]
    else:
        base_rel = ""

    target_dir = (dl / Path(*base_rel.split("\\"))) if base_rel else dl
    if not target_dir.is_dir():
        return {"ok": True, "base": base_rel, "folders": [], "downloads_dir": str(dl)}

    folders: list[str] = []
    try:
        for entry in os.scandir(target_dir):
            try:
                if entry.is_dir() and not entry.name.startswith("."):
                    rel = f"{base_rel}\\{entry.name}" if base_rel else entry.name
                    folders.append(rel)
            except OSError:
                continue
    except OSError:
        pass
    folders.sort(key=lambda s: s.lower())
    return {"ok": True, "base": base_rel, "folders": folders, "downloads_dir": str(dl)}


def get_known_tags() -> dict:
    """Возвращает известные имена/персоны из media_library.db (persons) и C:\\AI\\Order\\characters.txt."""
    seen: dict[str, str] = {}

    def _add(name: str):
        s = str(name or "").strip()
        if not s:
            return
        key = s.lower()
        if key not in seen:
            seen[key] = s

    conn = ADAPTER._connect()
    if conn:
        try:
            for (name,) in conn.execute("SELECT name FROM persons WHERE name IS NOT NULL AND TRIM(name) != ''"):
                _add(name)
        except Exception:
            pass
        finally:
            try:
                conn.close()
            except Exception:
                pass

    if CHARACTERS_TXT.is_file():
        try:
            for line in CHARACTERS_TXT.read_text(encoding="utf-8", errors="ignore").splitlines():
                s = line.strip()
                if s and not s.startswith("#"):
                    _add(s)
        except Exception:
            pass

    tags = sorted(seen.values(), key=lambda s: s.lower())
    return {"ok": True, "tags": tags, "count": len(tags)}


def _hex_to_u64(h: str) -> int | None:
    s = str(h or "").strip().lower()
    if not s or len(s) > 16:
        return None
    try:
        return int(s, 16)
    except ValueError:
        return None


def _hamming64(a: int, b: int) -> int:
    return (a ^ b).bit_count()


def _compute_image_phash_hex_from_pil(img) -> str:
    if not _imagehash or img is None:
        return ""
    try:
        if img.mode not in ("RGB", "L"):
            img = img.convert("RGB")
        return str(_imagehash.phash(img)).lower()
    except Exception:
        return ""


def _compute_image_phash_hex_bytes(data: bytes) -> str:
    if not _PILImage or not _imagehash or not data:
        return ""
    try:
        with _PILImage.open(io.BytesIO(data)) as img:
            return _compute_image_phash_hex_from_pil(img)
    except Exception:
        return ""


def _compute_file_phash_hex(file_path: Path, media_type: str) -> str:
    if not _imagehash:
        return ""
    if media_type == "photo":
        if not _PILImage:
            return ""
        try:
            with _PILImage.open(file_path) as img:
                return _compute_image_phash_hex_from_pil(img)
        except Exception:
            return ""
    if media_type == "video" and _cv2 is not None and _PILImage is not None:
        cap = None
        try:
            cap = _cv2.VideoCapture(str(file_path))
            if not cap.isOpened():
                return ""
            total_frames = int(cap.get(_cv2.CAP_PROP_FRAME_COUNT) or 0)
            target_frame = max(0, int(total_frames * 0.1)) if total_frames > 10 else 0
            if target_frame > 0:
                cap.set(_cv2.CAP_PROP_POS_FRAMES, target_frame)
            ok, frame = cap.read()
            if not ok or frame is None:
                cap.set(_cv2.CAP_PROP_POS_FRAMES, 0)
                ok, frame = cap.read()
            if ok and frame is not None:
                rgb = _cv2.cvtColor(frame, _cv2.COLOR_BGR2RGB)
                return _compute_image_phash_hex_from_pil(_PILImage.fromarray(rgb))
        except Exception:
            return ""
        finally:
            if cap is not None:
                try:
                    cap.release()
                except Exception:
                    pass
    return ""


class DeepMediaIndex:
    """Умный инкрементальный индекс по mtime+size для поиска дублей вне зависимости от метаданных (pHash)."""

    def __init__(self, db_path: Path = DEEP_INDEX_DB):
        self.db_path = db_path
        self._lock = threading.Lock()
        self._init_db()

    def _init_db(self):
        try:
            conn = sqlite3.connect(str(self.db_path), timeout=5.0)
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS files (
                    full_path TEXT PRIMARY KEY,
                    mtime REAL NOT NULL,
                    size_bytes INTEGER NOT NULL,
                    fast_hash TEXT NOT NULL,
                    phash_hex TEXT NOT NULL,
                    media_type TEXT NOT NULL
                )
                """
            )
            conn.commit()
            conn.close()
        except Exception:
            pass

    def sync_downloads(self, downloads_dirs: list[Path] | Path, max_depth: int = 5) -> tuple[int, int]:
        """Инкрементально обновляет индекс для всех папок загрузок (DownloadAI + Downloads) по (mtime, size)."""
        roots = [downloads_dirs] if isinstance(downloads_dirs, Path) else list(downloads_dirs or [])
        roots = [r for r in roots if r and r.is_dir()]
        if not roots:
            return 0, 0
        with self._lock:
            conn = sqlite3.connect(str(self.db_path), timeout=5.0)
            try:
                existing: dict[str, tuple[float, int]] = {}
                for fp, mt, sz in conn.execute("SELECT full_path, mtime, size_bytes FROM files"):
                    existing[fp] = (float(mt), int(sz))

                seen_paths: set[str] = set()
                to_upsert: list[tuple[str, float, int, str, str, str]] = []

                for downloads_dir in roots:
                    base_parts = len(downloads_dir.parts)
                    for root, dirs, files in os.walk(downloads_dir):
                        if len(Path(root).parts) - base_parts >= max_depth:
                            dirs[:] = []
                        for fname in files:
                            ext = os.path.splitext(fname)[1].lower()
                            if ext not in ALL_MEDIA_EXTS:
                                continue
                            fp = Path(root) / fname
                            fp_str = str(fp)
                            seen_paths.add(fp_str)
                            try:
                                st = fp.stat()
                            except OSError:
                                continue
                            mt = round(st.st_mtime, 2)
                            sz = int(st.st_size)
                            prev = existing.get(fp_str)
                            if prev and abs(prev[0] - mt) < 0.05 and prev[1] == sz:
                                continue
                            mtype = "video" if ext in VIDEO_EXTS else "photo"
                            fhash = compute_fast_hash_64k(fp).lower()
                            ph = _compute_file_phash_hex(fp, mtype)
                            to_upsert.append((fp_str, mt, sz, fhash, ph, mtype))

                if to_upsert:
                    conn.executemany(
                        "INSERT OR REPLACE INTO files (full_path, mtime, size_bytes, fast_hash, phash_hex, media_type) VALUES (?,?,?,?,?,?)",
                        to_upsert,
                    )

                stale = [p for p in existing.keys() if p not in seen_paths]
                if stale:
                    conn.executemany("DELETE FROM files WHERE full_path = ?", [(p,) for p in stale])

                if to_upsert or stale:
                    conn.commit()
                total = conn.execute("SELECT COUNT(*) FROM files").fetchone()[0]
                return len(to_upsert), int(total)
            finally:
                conn.close()

    def deep_search(self, payload: dict) -> dict:
        t0 = time.perf_counter()
        media_type = str(payload.get("media_type") or payload.get("mediaType") or "").strip().lower()
        max_hamming = int(payload.get("max_hamming") or 8)
        max_hamming = max(0, min(20, max_hamming))

        data_b64 = str(payload.get("data_b64") or "").strip()
        frame_b64 = str(payload.get("frame_b64") or "").strip()
        data_bytes = b""
        frame_bytes = b""
        if data_b64:
            if "," in data_b64[:64]:
                data_b64 = data_b64.split(",", 1)[1]
            try:
                data_bytes = base64.b64decode(data_b64)
            except Exception:
                data_bytes = b""
        if frame_b64:
            if "," in frame_b64[:64]:
                frame_b64 = frame_b64.split(",", 1)[1]
            try:
                frame_bytes = base64.b64decode(frame_b64)
            except Exception:
                frame_bytes = b""

        query_hashes: set[str] = set()
        for k in ("hash", "diskHash"):
            v = str(payload.get(k) or "").strip().lower()
            if v:
                query_hashes.add(v)
        if data_bytes:
            query_hashes.add(hashlib.sha256(data_bytes[:FAST_HASH_BYTES]).hexdigest().lower())
            query_hashes.add(hashlib.sha256(data_bytes).hexdigest().lower())

        query_phash_hex = ""
        if frame_bytes:
            query_phash_hex = _compute_image_phash_hex_bytes(frame_bytes)
        elif data_bytes:
            if media_type == "video":
                tmp_path = None
                try:
                    with tempfile.NamedTemporaryFile(delete=False, suffix=".mp4") as tf:
                        tf.write(data_bytes)
                        tmp_path = Path(tf.name)
                    query_phash_hex = _compute_file_phash_hex(tmp_path, "video")
                finally:
                    if tmp_path:
                        try:
                            tmp_path.unlink(missing_ok=True)
                        except Exception:
                            pass
            else:
                query_phash_hex = _compute_image_phash_hex_bytes(data_bytes)

        query_phash_int = _hex_to_u64(query_phash_hex)

        # 1. Инкрементально обновляем индекс DownloadAI + Downloads (по mtime+size)
        scanned_new, dl_total = self.sync_downloads(get_download_roots())

        matches_by_path: dict[str, dict] = {}
        total_checked = 0

        def _register(fp: str, fname: str, sz: int, match_type: str, hamming: int, source: str, date_str: str = ""):
            p = Path(fp)
            if not p.is_file():
                return
            sim = 100 if match_type == "exact" else max(0, round((1.0 - hamming / 64.0) * 100))
            rec = {
                "path": str(p),
                "filename": fname or p.name,
                "dir": str(p.parent),
                "size": int(sz or 0),
                "match_type": match_type,
                "hamming": int(hamming),
                "similarity": int(sim),
                "source": source,
                "date": str(date_str or ""),
            }
            prev = matches_by_path.get(str(p))
            if not prev or (prev["match_type"] != "exact" and match_type == "exact") or hamming < prev["hamming"]:
                matches_by_path[str(p)] = rec

        # 2. Поиск по индексу Downloads
        with self._lock:
            conn = sqlite3.connect(str(self.db_path), timeout=5.0)
            try:
                for fp, mt, sz, fhash, ph_hex, mtype in conn.execute(
                    "SELECT full_path, mtime, size_bytes, fast_hash, phash_hex, media_type FROM files"
                ):
                    if media_type and mtype and mtype != media_type:
                        continue
                    total_checked += 1
                    if fhash and fhash in query_hashes:
                        _register(fp, Path(fp).name, sz, "exact", 0, "downloads")
                        continue
                    if query_phash_int is not None and ph_hex:
                        cand_int = _hex_to_u64(ph_hex)
                        if cand_int is not None:
                            dist = _hamming64(query_phash_int, cand_int)
                            if dist <= max_hamming:
                                _register(fp, Path(fp).name, sz, "visual", dist, "downloads")
            finally:
                conn.close()

        # 3. Поиск по всей media_library.db (25k+ файлов, готовые phash / phash_video / sha256)
        ml_conn = ADAPTER._connect()
        if ml_conn:
            try:
                cols = ADAPTER._get_columns(ml_conn)
                not_del = "AND COALESCE(is_deleted, 0) = 0" if "is_deleted" in cols else ""
                ph_col = "phash" if "phash" in cols else "''"
                vph_col = "phash_video" if "phash_video" in cols else "''"
                sha_col = "sha256" if "sha256" in cols else "''"
                sz_col = "size_bytes" if "size_bytes" in cols else "0"
                dt_col = "created_at" if "created_at" in cols else "''"
                sql = f"SELECT full_path, filename, {sz_col}, {sha_col}, {ph_col}, {vph_col}, {dt_col} FROM media_files WHERE 1=1 {not_del}"
                for fp, fname, sz, sha, ph, vph, dt in ml_conn.execute(sql):
                    if media_type and _infer_media_type(fname or fp) != media_type:
                        continue
                    total_checked += 1
                    sha_l = str(sha or "").lower()
                    if sha_l and sha_l in query_hashes:
                        _register(fp, fname, sz, "exact", 0, "media_library", dt)
                        continue
                    if query_phash_int is not None:
                        cand_hex = (vph if _infer_media_type(fname or fp) == "video" else ph) or ph or vph
                        cand_int = _hex_to_u64(cand_hex)
                        if cand_int is not None:
                            dist = _hamming64(query_phash_int, cand_int)
                            if dist <= max_hamming:
                                _register(fp, fname, sz, "visual", dist, "media_library", dt)
            except Exception:
                pass
            finally:
                try:
                    ml_conn.close()
                except Exception:
                    pass

        # Также проверим fast_hash_64k индекс адаптера
        if query_hashes:
            with ADAPTER._lock:
                for h in query_hashes:
                    hit = ADAPTER._hash_index.get(h)
                    if hit and (not media_type or _infer_media_type(hit["filename"]) == media_type):
                        _register(hit["full_path"], hit["filename"], hit.get("size_bytes") or 0, "exact", 0, "media_library", hit.get("date") or "")

        results = sorted(
            matches_by_path.values(),
            key=lambda r: (0 if r["match_type"] == "exact" else 1, r["hamming"], r["path"].lower()),
        )[:8]
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        return {
            "ok": True,
            "version": API_VERSION,
            "found": len(results) > 0,
            "matches": results,
            "query_phash": query_phash_hex,
            "scanned_new": scanned_new,
            "downloads_indexed": dl_total,
            "total_checked": total_checked,
            "elapsed_ms": elapsed_ms,
        }


DEEP_INDEX = DeepMediaIndex()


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
                "deep_check_available": bool(_PILImage and _imagehash),
            })
        elif self.path == "/api/known_tags":
            self._send_json(200, get_known_tags())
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
            elif self.path == "/api/list_folders":
                res = list_downloads_subfolders(payload.get("prefix") or "")
                self._send_json(200 if res.get("ok") else 400, res)
            elif self.path == "/api/deep_check":
                res = DEEP_INDEX.deep_search(payload)
                self._send_json(200, res)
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
