"""Caché persistente de audio: el id es el hash de todo lo que cambia el resultado."""
import hashlib
import json
import os
import re
import threading

ID_PATTERN = re.compile(r"^[0-9a-f]{32}$")


class AudioCache:
    def __init__(self, directory, max_mb):
        self.directory = directory
        self.max_bytes = max_mb * 1024 * 1024
        self.hits = 0
        self.misses = 0
        self.lock = threading.Lock()
        self.building = {}  # id → cerrojo: la misma frase pedida a la vez se genera una sola vez

    @staticmethod
    def key(parts):
        return hashlib.sha256(json.dumps(parts, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:32]

    def path(self, audio_id):
        if not ID_PATTERN.match(audio_id):
            return None
        return self.directory / f"{audio_id}.wav"

    def get(self, audio_id):
        path = self.path(audio_id)
        if path and path.is_file() and path.stat().st_size > 44:
            os.utime(path)  # para descartar primero lo que hace más que no se usa
            return path
        return None

    def build(self, audio_id, writer):
        """writer(ruta_temporal) genera el audio; se publica de forma atómica. → (ruta, ya_existía)."""
        with self.lock:
            guard = self.building.setdefault(audio_id, threading.Lock())
        with guard:
            found = self.get(audio_id)
            if found:
                return found, True
            self.directory.mkdir(parents=True, exist_ok=True)
            final = self.path(audio_id)
            temp = self.directory / f".{audio_id}.{os.getpid()}.{threading.get_ident()}.part"
            try:
                writer(temp)
                temp.replace(final)
            finally:
                temp.unlink(missing_ok=True)
                with self.lock:
                    self.building.pop(audio_id, None)
        self.trim(keep=final)
        return final, False

    def files(self):
        return list(self.directory.glob("*.wav")) if self.directory.is_dir() else []

    def trim(self, keep=None):
        with self.lock:
            entries = sorted(((f.stat().st_mtime, f.stat().st_size, f) for f in self.files()), key=lambda e: e[0])
            total = sum(e[1] for e in entries)
            for _, size, f in entries:
                if total <= self.max_bytes:
                    break
                if f != keep:
                    f.unlink(missing_ok=True)
                    total -= size

    def stats(self):
        sizes = [f.stat().st_size for f in self.files()]
        return {"files": len(sizes), "bytes": sum(sizes), "max_bytes": self.max_bytes, "hits": self.hits, "misses": self.misses}

    def clear(self):
        removed = 0
        for f in self.files():
            f.unlink(missing_ok=True)
            removed += 1
        return removed
