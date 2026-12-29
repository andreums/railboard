"""Configuración por variables de entorno."""
import os
from dataclasses import dataclass, field
from pathlib import Path


def _int(name, default):
    return int(os.environ.get(name) or default)


@dataclass
class Settings:
    data_dir: Path = field(default_factory=lambda: Path(os.environ.get("VOICE_DATA_DIR") or "/app/tts"))
    bundled_dir: str = field(default_factory=lambda: os.environ.get("VOICE_BUNDLED_DIR", ""))
    engine: str = field(default_factory=lambda: os.environ.get("VOICE_ENGINE") or "piper")
    idle_seconds: int = field(default_factory=lambda: _int("VOICE_IDLE_SECONDS", 300))
    max_models: int = field(default_factory=lambda: _int("VOICE_MAX_MODELS", 2))
    queue_max: int = field(default_factory=lambda: _int("VOICE_QUEUE_MAX", 24))
    timeout: int = field(default_factory=lambda: _int("VOICE_TIMEOUT_SECONDS", 30))
    cache_max_mb: int = field(default_factory=lambda: _int("VOICE_CACHE_MAX_MB", 500))
    max_chars: int = field(default_factory=lambda: _int("VOICE_MAX_CHARS", 600))
    clone_model_dir: str = field(default_factory=lambda: os.environ.get("VOICE_CLONE_MODEL_DIR") or "/opt/railboard-clone")
    clone_timeout: int = field(default_factory=lambda: _int("VOICE_CLONE_TIMEOUT_SECONDS", 90))
    threads: int = field(default_factory=lambda: _int("VOICE_THREADS", 2))

    @property
    def voice_dirs(self):
        # Primero las voces añadidas al volumen: si un id está en las dos, manda esa.
        dirs = [self.data_dir / "voices"]
        if self.bundled_dir:
            dirs.append(Path(self.bundled_dir))
        return dirs
