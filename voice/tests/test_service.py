import shutil
import wave

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.profiles import apply_pronunciations
from app.templates import TEMPLATES, render

pytestmark = pytest.mark.skipif(not shutil.which("ffmpeg"), reason="necesita ffmpeg")


def put_voice(directory, voice_id, code):
    directory.mkdir(parents=True, exist_ok=True)
    (directory / f"{voice_id}.onnx").write_bytes(b"x")
    (directory / f"{voice_id}.onnx.json").write_text('{"language": {"code": "%s"}}' % code)


@pytest.fixture
def client(tmp_path):
    for voice_id, code in (("es_ES-davefx-medium", "es_ES"), ("ca_ES-upc_ona-medium", "ca_ES"), ("en_GB-cori-medium", "en_GB")):
        put_voice(tmp_path / "bundled", voice_id, code)
    settings = Settings(data_dir=tmp_path / "data", bundled_dir=str(tmp_path / "bundled"), engine="fake")
    with TestClient(create_app(settings)) as c:
        yield c


def duration(data, tmp_path):
    f = tmp_path / "d.wav"
    f.write_bytes(data)
    with wave.open(str(f)) as w:
        return w.getnframes() / w.getframerate()


def test_health_and_catalog(client):
    assert client.get("/health").json()["status"] == "ok"
    body = client.get("/voices").json()
    assert [v["id"] for v in body["voices"]] == ["ca_ES-upc_ona-medium", "en_GB-cori-medium", "es_ES-davefx-medium"]
    assert "path" not in body["voices"][0]
    assert [p["id"] for p in body["profiles"]] == ["clasica", "moderna", "cercanias", "larga-distancia", "historica"]


def test_plain_voice_is_untouched_and_cached(client):
    first = client.post("/synthesize", json={"voice": "es_ES-davefx-medium", "text": "Hola"}).json()
    again = client.post("/synthesize", json={"voice": "es_ES-davefx-medium", "text": "  Hola "}).json()
    assert first["id"] == first["raw_id"] == again["id"]
    assert (first["cached"], again["cached"]) == (False, True)
    audio = client.get(first["url"])
    assert audio.content[:4] == b"RIFF" and audio.headers["x-synthetic-voice"] == "true"
    stats = client.get("/cache/stats").json()
    assert stats["files"] == 1 and (stats["hits"], stats["misses"]) == (1, 1)


def test_profile_keeps_raw_and_processed(client, tmp_path):
    out = client.post("/synthesize", json={"voice": "clasica.es", "text": "Tren con destino Madrid"}).json()
    assert out["id"] != out["raw_id"]
    raw, processed = client.get(f"/audio/{out['raw_id']}").content, client.get(out["url"]).content
    # la señal previa y la reverberación lo alargan
    assert duration(processed, tmp_path) > duration(raw, tmp_path) + 1.2
    no_chime = client.post("/synthesize", json={"voice": "clasica", "language": "es", "text": "Tren con destino Madrid", "chime": False}).json()
    assert no_chime["id"] != out["id"] and no_chime["raw_id"] == out["raw_id"]


@pytest.mark.parametrize("effects", [{"distortion": 0.8}, {"band_filter": [300, 3000]}, {"equalizer": True}, {"normalize": False}])
def test_each_effect_renders(client, effects):
    res = client.post("/synthesize", json={"voice": "es_ES-davefx-medium", "text": "Prueba", "effects": effects, "pitch": 1.5})
    assert res.status_code == 200
    assert client.get(res.json()["url"]).content[:4] == b"RIFF"


def test_profiles_crud_and_revision(client):
    body = {"id": "mi-estacion", "name": "Mi estación", "voices": {"es": "es_ES-davefx-medium"}}
    assert client.post("/voices", json=body).status_code == 201
    assert client.post("/voices", json=body).status_code == 409
    old = client.post("/synthesize", json={"voice": "mi-estacion.es", "text": "Hola"}).json()
    changed = client.put("/voices/mi-estacion", json={"name": "Mi estación", "speed": 1.3, "voices": body["voices"]}).json()
    assert changed["revision"] == 2
    assert client.post("/synthesize", json={"voice": "mi-estacion.es", "text": "Hola"}).json()["id"] != old["id"]
    assert client.delete("/voices/mi-estacion").json() == {"result": "deleted"}
    assert client.delete("/voices/mi-estacion").status_code == 404
    client.put("/voices/clasica", json={"name": "Otra"})
    assert client.delete("/voices/clasica").json() == {"result": "restored"}
    assert client.get("/voices").json()["profiles"][0]["name"] == "Megafonía clásica"


def test_own_voice_requires_consent(client):
    body = {"id": "propia", "name": "Propia", "own_voice": True}
    assert client.post("/voices", json=body).status_code == 422
    consent = {"speaker": "Ana", "granted": False, "granted_on": "2026-12-24"}
    assert client.post("/voices", json={**body, "consent": consent}).status_code == 422
    assert client.post("/voices", json={**body, "consent": {**consent, "granted": True}}).status_code == 201


def test_announcement_in_three_languages(client, tmp_path):
    res = client.post("/announcements/generate", json={"voice": "moderna", "template": "delay", "languages": ["es", "va", "en"],
                                                        "variables": {"service": "regional", "destination": "València Nord", "delay": 7}})
    assert res.status_code == 200, res.text
    body = res.json()
    assert [p["voice"] for p in body["parts"]] == ["moderna.es", "moderna.ca", "moderna.en"]
    assert "retard" in body["parts"][1]["text"]
    total = duration(client.get(body["url"]).content, tmp_path)
    assert total > sum(duration(client.get(p["url"]).content, tmp_path) for p in body["parts"])


@pytest.mark.parametrize("body,status", [
    ({"voice": "es_ES-davefx-medium", "text": "   "}, 400),
    ({"voice": "es_ES-davefx-medium", "text": "x" * 601}, 400),
    ({"voice": "nadie", "text": "Hola"}, 404),
    ({"voice": "es_ES-davefx-medium", "text": "Hola", "effects": {"nada": 1}}, 400),
    ({"voice": "es_ES-davefx-medium", "text": "Hola", "effects": {"reverb": 9}}, 422),
])
def test_rejects_bad_input(client, body, status):
    res = client.post("/synthesize", json=body)
    assert res.status_code == status, res.text


def test_audio_id_is_not_a_path(client):
    for bad in ("..%2F..%2Fprofiles.json", "abc", "A" * 32):
        assert client.get(f"/audio/{bad}").status_code == 404


def test_missing_data_and_cache_clear(client):
    assert client.post("/announcements/generate", json={"voice": "moderna", "template": "delay", "variables": {}}).status_code == 400
    client.post("/synthesize", json={"voice": "es_ES-davefx-medium", "text": "Hola"})
    assert client.delete("/cache").json()["removed"] >= 1
    assert client.get("/cache/stats").json()["files"] == 0


def test_queue_full(client):
    client.app.state.service.pending = client.app.state.service.settings.queue_max
    assert client.post("/synthesize", json={"voice": "es_ES-davefx-medium", "text": "Nuevo"}).status_code == 503


def test_templates_cover_every_language():
    variables = {"service": "AVE", "destination": "Madrid", "platform": 2, "delay": 5, "connections": ["C1", "C2"], "stops": ["Xàtiva", "Almansa", "Albacete"]}
    for name, by_language in TEMPLATES.items():
        assert set(by_language) == {"es", "va", "ca", "en"}
        for language in by_language:
            assert "{" not in render(name, language, variables)
    assert render("intermediate_stops", "es", variables).endswith("Xàtiva, Almansa y Albacete.")


def test_pronunciations_whole_words():
    assert apply_pronunciations("Tren AVE de la Avenida", {"ave": "ave rápido"}) == "Tren ave rápido de la Avenida"


def test_voice_must_speak_the_language(client):
    for voice in ("es_ES-davefx-medium", "moderna.es"):
        res = client.post("/announcements/generate", json={"voice": voice, "languages": ["es", "en"], "template": "final_station", "variables": {"destination": "Alcoi"}})
        assert res.status_code == 400, res.text
    assert client.post("/synthesize", json={"voice": "es_ES-davefx-medium", "text": "Hi", "language": "en"}).status_code == 400


def test_every_wav_is_labelled_synthetic(client):
    out = client.post("/synthesize", json={"voice": "moderna.es", "text": "Hola"}).json()
    for audio_id in (out["id"], out["raw_id"]):
        assert "Voz sintética".encode() in client.get(f"/audio/{audio_id}").content


def test_same_phrase_at_once_is_generated_once(client):
    from concurrent.futures import ThreadPoolExecutor
    calls = []
    engine = client.app.state.service.engine
    original = engine.synthesize
    engine.synthesize = lambda *a: (calls.append(1), __import__("time").sleep(0.2), original(*a))
    with ThreadPoolExecutor(6) as pool:
        codes = list(pool.map(lambda _: client.post("/synthesize", json={"voice": "es_ES-davefx-medium", "text": "A la vez"}).status_code, range(6)))
    assert codes == [200] * 6 and len(calls) == 1


def test_range_requests(client):
    out = client.post("/synthesize", json={"voice": "es_ES-davefx-medium", "text": "Hola"}).json()
    res = client.get(out["url"], headers={"Range": "bytes=0-1"})
    assert res.status_code == 206 and res.content == b"RI"
