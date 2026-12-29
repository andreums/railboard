"""Integración con Piper real: solo corre donde hay voces instaladas (imagen Docker)."""
import os
import wave
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app

BUNDLED = os.environ.get("VOICE_BUNDLED_DIR", "")
pytestmark = pytest.mark.skipif(not (BUNDLED and list(Path(BUNDLED).glob("es_ES-*.onnx"))), reason="sin voces instaladas")


def test_real_synthesis_and_idle_unload(tmp_path):
    settings = Settings(data_dir=tmp_path, bundled_dir=BUNDLED, engine="piper", idle_seconds=1)
    with TestClient(create_app(settings)) as client:
        assert client.get("/health").json()["model_loaded"] is False  # carga diferida
        out = client.post("/synthesize", json={"voice": "clasica.es", "text": "El tren con destino a València Nord. Vía dos."}).json()
        path = tmp_path / "out.wav"
        path.write_bytes(client.get(out["url"]).content)
        with wave.open(str(path)) as wav:
            assert wav.getnframes() / wav.getframerate() > 3
        assert client.get("/health").json()["model_loaded"] is True
        import time
        time.sleep(4)
        assert client.get("/health").json()["model_loaded"] is False  # liberado por inactividad
        again = client.post("/synthesize", json={"voice": "es_ES-davefx-medium", "text": "Vía tres."})
        assert again.status_code == 200  # el proceso vuelve a arrancar


def test_real_cloning(tmp_path):
    settings = Settings(data_dir=tmp_path, bundled_dir=BUNDLED, engine="piper")
    if not (Path(settings.clone_model_dir) / "checkpoint.pth").is_file():
        pytest.skip("sin modelo de clonación")
    with TestClient(create_app(settings)) as client:
        # como «persona», otra voz de Piper
        other = client.post("/synthesize", json={"voice": "fr_FR-siwis-medium", "text": "Bonjour à toutes et à tous. Le train arrivera dans quelques minutes, veuillez rester derrière la ligne jaune et ne pas oublier vos bagages."}).json()
        data = client.get(other["url"]).content
        profile = client.post("/voices/clone", files={"sample": ("m.wav", data, "audio/wav")},
                              data={"name": "Prueba", "speaker": "Voz sintética", "consent": "true"}).json()
        out = client.post("/synthesize", json={"voice": f"{profile['id']}.es", "text": "El tren efectuará su salida por la vía dos."})
        assert out.status_code == 200 and out.json()["id"] != out.json()["raw_id"]
        assert len(client.get(out.json()["url"]).content) > 40_000
