#!/usr/bin/env python3
"""
Локальный хелпер для MOSSAD: открывает Проводник Windows и выделяет скачанный файл.
Слушает http://127.0.0.1:5998 (без внешних зависимостей, только stdlib).
"""
import json
import os
import subprocess
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST = "127.0.0.1"
PORT = 5998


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


def find_downloaded_file(downloads_dir: Path, filename: str) -> Path | None:
    """Ищет файл по имени в Downloads и подпапках (до глубины 4)."""
    if not filename:
        return None
    clean_name = Path(filename).name
    direct = downloads_dir / clean_name
    if direct.is_file():
        return direct

    # Рекурсивный поиск в подпапках (например, если настроена подпапка сайта)
    max_depth = 4
    base_parts = len(downloads_dir.parts)
    for root, dirs, files in os.walk(downloads_dir):
        depth = len(Path(root).parts) - base_parts
        if depth >= max_depth:
            dirs[:] = []
        if clean_name in files:
            return Path(root) / clean_name

    # Мягкий поиск по началу имени (если расширение/суффикс чуть отличается)
    stem = Path(clean_name).stem.lower()
    if len(stem) >= 6:
        for root, dirs, files in os.walk(downloads_dir):
            depth = len(Path(root).parts) - base_parts
            if depth >= max_depth:
                dirs[:] = []
            for f in files:
                if f.lower().startswith(stem):
                    return Path(root) / f
    return None


def reveal_in_explorer(filename: str) -> dict:
    downloads_dir = get_downloads_dir()
    found = find_downloaded_file(downloads_dir, filename)
    if found and found.exists():
        if os.name == "nt":
            subprocess.Popen(["explorer", "/select,", str(found)])
        return {"ok": True, "found": True, "path": str(found)}
    if os.name == "nt" and downloads_dir.exists():
        subprocess.Popen(["explorer", str(downloads_dir)])
    return {"ok": True, "found": False, "path": str(downloads_dir)}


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
            self._send_json(200, {"ok": True, "service": "mossad-reveal"})
        else:
            self._send_json(404, {"ok": False, "error": "not_found"})

    def do_POST(self):
        if self.path != "/api/reveal_file":
            self._send_json(404, {"ok": False, "error": "not_found"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0") or 0)
            raw = self.rfile.read(length) if length > 0 else b"{}"
            payload = json.loads(raw.decode("utf-8") or "{}")
            filename = str(payload.get("filename") or "").strip()
            res = reveal_in_explorer(filename)
            self._send_json(200, res)
        except Exception as exc:
            self._send_json(500, {"ok": False, "error": str(exc)})

    def log_message(self, format, *args):
        pass


if __name__ == "__main__":
    server = ThreadingHTTPServer((HOST, PORT), RevealHandler)
    print(f"[MOSSAD Reveal] Listening on http://{HOST}:{PORT}")
    server.serve_forever()
