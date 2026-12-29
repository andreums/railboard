"""Voces clonadas (con el conversor simulado; la conversión real se prueba en test_piper.py)."""
import io
import math
import struct
import wave

from test_service import client, pytestmark  # noqa: F401


def sample(seconds, rate=16000):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(b"".join(struct.pack("<h", int(9000 * math.sin(2 * math.pi * 180 * i / rate))) for i in range(int(rate * seconds))))
    return buf.getvalue()


def clone(client, data=None, **form):
    return client.post("/voices/clone", files={"sample": ("voz.wav", data or sample(9), "audio/wav")},
                       data={"name": "Voz de Ana", "speaker": "Ana", "consent": "true", "organization": "7", **form})


def test_clone_creates_private_profile_and_converts(client, tmp_path):
    profile = clone(client).json()
    assert profile["id"].startswith("voz-") and profile["clone"] and profile["public"] is False
    assert profile["own_voice"] and profile["consent"]["speaker"] == "Ana" and profile["organization"] == 7
    out = client.post("/synthesize", json={"voice": f"{profile['id']}.es", "text": "Hola"}).json()
    assert out["id"] != out["raw_id"]
    assert client.get(out["url"]).status_code == 200
    # solo queda el timbre, no la grabación
    assert [p.name for p in (tmp_path / "data" / "clones").iterdir()] == [f"{profile['id']}.pt"]


def test_clone_needs_consent_speech_and_audio(client):
    assert clone(client, consent="false").status_code == 400
    assert clone(client, data=sample(2)).status_code == 400
    assert clone(client, data=b"#EXTM3U\nhttp://example.invalid/a.ts\n").status_code == 400
    assert clone(client, speaker=" ").status_code == 422


def test_edit_cannot_alter_clone_and_delete_forgets_it(client, tmp_path):
    profile = clone(client).json()
    edited = client.put(f"/voices/{profile['id']}", json={"name": "Otra", "public": True, "organization": 99}).json()
    assert edited["name"] == "Otra" and edited["public"] is True
    assert (edited["clone"], edited["organization"], edited["consent"]) == (profile["clone"], 7, profile["consent"])
    client.post("/synthesize", json={"voice": f"{profile['id']}.es", "text": "Hola"})
    assert client.delete(f"/voices/{profile['id']}").json() == {"result": "deleted"}
    assert not list((tmp_path / "data" / "clones").iterdir())
    assert client.get("/cache/stats").json()["files"] == 0


def test_a_normal_profile_cannot_claim_a_clone(client):
    created = client.post("/voices", json={"id": "falsa", "name": "x", "clone": "abc", "organization": 3}).json()
    assert created["clone"] is None and created["organization"] is None
