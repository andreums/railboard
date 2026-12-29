"""Motores de síntesis. Un motor nuevo implementa VoiceEngine y se registra en ENGINES."""
import json
import math
import os
import struct
import subprocess
import sys
import threading
import time
import wave
from abc import ABC, abstractmethod
from pathlib import Path
from select import select


class EngineError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


class VoiceEngine(ABC):
    name = ""

    def __init__(self, settings):
        self.settings = settings

    def voices(self):
        """Voces instaladas: [{id, name, lang, quality, engine, path}], sin ids repetidos."""
        found = {}
        for directory in self.settings.voice_dirs:
            if not directory.is_dir():
                continue
            for model in sorted(directory.glob("*.onnx")):
                config = Path(f"{model}.json")
                if not config.is_file() or model.stem in found:
                    continue
                parts = model.stem.split("-")
                lang = parts[0]
                try:
                    lang = json.loads(config.read_text(encoding="utf-8"))["language"]["code"]
                except (ValueError, KeyError, TypeError, OSError):
                    pass
                name = (parts[1] if len(parts) > 1 else model.stem).split("_")[-1]
                found[model.stem] = {"id": model.stem, "name": name[:1].upper() + name[1:], "lang": lang.replace("_", "-"),
                                     "quality": parts[2] if len(parts) > 2 else "", "engine": self.name, "path": str(model)}
        return sorted(found.values(), key=lambda v: (v["lang"], v["name"]))

    @abstractmethod
    def synthesize(self, voice, text, params, out):
        """Escribe en `out` un WAV con `text`. `params`: length_scale, sentence_silence, speaker_id."""

    def loaded(self):
        return False

    def close(self):
        pass


class Worker:
    """Proceso de inferencia aparte: se arranca a la primera petición y se cierra por inactividad."""

    def __init__(self, command, idle_seconds, timeout):
        self.command, self.idle_seconds, self.timeout = command, idle_seconds, timeout
        self.process = None
        self.lock = threading.Lock()
        self.used = time.monotonic()
        self._stop = threading.Event()
        threading.Thread(target=self._reap, daemon=True).start()

    def loaded(self):
        return self.process is not None and self.process.poll() is None

    def _reap(self):
        while not self._stop.wait(min(5, max(1, self.idle_seconds))):
            if time.monotonic() - self.used < self.idle_seconds:
                continue
            if self.lock.acquire(blocking=False):
                try:
                    self._kill()
                finally:
                    self.lock.release()

    def _kill(self):
        if self.process:
            self.process.kill()
            self.process.wait()
            self.process = None

    def request(self, payload):
        with self.lock:
            self.used = time.monotonic()
            if not self.loaded():
                # sin este límite, glibc reserva una zona por hilo y la memoria crece con cada tamaño de frase
                self.process = subprocess.Popen(self.command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1,
                                                env={**os.environ, "MALLOC_ARENA_MAX": "2", "MALLOC_TRIM_THRESHOLD_": "131072"})
            try:
                self.process.stdin.write(json.dumps(payload) + "\n")
                self.process.stdin.flush()
                if not select([self.process.stdout], [], [], self.timeout)[0]:
                    self._kill()
                    raise EngineError(504, "La síntesis de voz ha tardado demasiado")
                line = self.process.stdout.readline()
            except (BrokenPipeError, OSError):
                line = ""
            self.used = time.monotonic()
            if not line:
                self._kill()
                raise EngineError(500, "El proceso de síntesis terminó inesperadamente")
        return json.loads(line)

    def close(self):
        self._stop.set()
        with self.lock:
            self._kill()


class PiperEngine(VoiceEngine):
    name = "piper"

    def __init__(self, settings, command=None):
        super().__init__(settings)
        self.worker = Worker(command or [sys.executable, "-m", "app.worker"], settings.idle_seconds, settings.timeout)

    def loaded(self):
        return self.worker.loaded()

    def synthesize(self, voice, text, params, out):
        reply = self.worker.request({"model": voice["path"], "text": text, "out": str(out), **params})
        if not reply["ok"]:
            raise EngineError(500, f"Piper falló: {reply['error']}")

    def close(self):
        self.worker.close()


class FakeEngine(VoiceEngine):
    """Para pruebas: un tono cuya duración depende del texto. No usa Piper."""

    name = "fake"

    def synthesize(self, voice, text, params, out):
        rate = 22050
        frames = int(rate * min(3.0, 0.3 + len(text) * 0.02) * (params.get("length_scale") or 1))
        with wave.open(str(out), "wb") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(rate)
            wav.writeframes(b"".join(struct.pack("<h", int(6000 * math.sin(2 * math.pi * 220 * i / rate))) for i in range(frames)))


ENGINES = {"piper": PiperEngine, "fake": FakeEngine}
