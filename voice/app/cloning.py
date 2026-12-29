"""Voces clonadas: valida la muestra, guarda solo el timbre (no el audio) y convierte la salida de Piper."""
import hashlib
import shutil
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

from .engines import EngineError, Worker

VERSION = "openvoice-v2-1"  # súbelo si cambia la conversión
MAX_BYTES = 15 * 1024 * 1024
MAX_SECONDS = 120
MIN_SPEECH_SECONDS = 6


class Cloner:
    def __init__(self, settings):
        self.directory = settings.data_dir / "clones"
        self.model_dir = Path(settings.clone_model_dir)
        self.fake = settings.engine == "fake"
        self.worker = None if self.fake else Worker([sys.executable, "-m", "app.clone_worker"], settings.idle_seconds, settings.clone_timeout)

    def available(self):
        return self.fake or (self.model_dir / "checkpoint.pth").is_file()

    def embedding(self, profile_id):
        return self.directory / f"{profile_id}.pt"

    def _request(self, payload):
        reply = self.worker.request(payload)
        if not reply["ok"]:
            raise EngineError(500, f"La conversión de voz falló: {reply['error']}")

    def enroll(self, profile_id, data):
        """Muestra de audio (bytes) → timbre guardado. Devuelve su huella. El audio se borra."""
        if not self.available():
            raise EngineError(503, "Esta instalación no incluye el modelo de clonación")
        if not data or len(data) > MAX_BYTES:
            raise EngineError(400, "La muestra debe ocupar como máximo 15 MB")
        with tempfile.TemporaryDirectory() as work:
            source, speech = Path(work) / "muestra", Path(work) / "voz.wav"
            source.write_bytes(data)
            # sin lista de protocolos, un archivo subido podría hacer que FFmpeg abriera direcciones de red
            result = subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-protocol_whitelist", "file,pipe", "-i", str(source), "-vn",
                                     "-t", str(MAX_SECONDS), "-af", "silenceremove=stop_periods=-1:stop_duration=0.3:stop_threshold=-40dB",
                                     "-ac", "1", "-ar", "22050", "-c:a", "pcm_s16le", str(speech)], capture_output=True, timeout=60)
            if result.returncode != 0 or not speech.is_file():
                raise EngineError(400, "No se puede leer el audio (usa WAV, MP3, M4A u OGG)")
            with wave.open(str(speech), "rb") as wav:
                seconds = wav.getnframes() / wav.getframerate()
            if seconds < MIN_SPEECH_SECONDS:
                raise EngineError(400, f"Se necesitan al menos {MIN_SPEECH_SECONDS} segundos de habla; la muestra tiene {seconds:.0f}")
            self.directory.mkdir(parents=True, exist_ok=True)
            target = self.embedding(profile_id)
            if self.fake:
                shutil.copyfile(speech, target)
            else:
                self._request({"op": "embed", "audio": str(speech), "out": str(target)})
        return hashlib.sha256(target.read_bytes()).hexdigest()[:16]

    def convert(self, profile_id, source, out):
        target = self.embedding(profile_id)
        if not target.is_file():
            raise EngineError(404, "Falta el timbre de esta voz clonada; vuelve a clonarla")
        if self.fake:
            shutil.copyfile(source, out)
        else:
            self._request({"op": "convert", "source": str(source), "embedding": str(target), "out": str(out)})

    def forget(self, profile_id):
        self.embedding(profile_id).unlink(missing_ok=True)

    def close(self):
        if self.worker:
            self.worker.close()
