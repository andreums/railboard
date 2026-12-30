import shutil
import wave

import pytest

from app import bank, bank_install
from test_service import client, duration  # noqa: F401 (client es un fixture)

pytestmark = pytest.mark.skipif(not shutil.which("ffmpeg"), reason="necesita ffmpeg")


def make_bank(directory, fragments):
    directory.mkdir(parents=True, exist_ok=True)
    items = []
    for i, text in enumerate(fragments):
        with wave.open(str(directory / f"{i}.wav"), "wb") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(24000)
            wav.writeframes(bytes(24000))  # medio segundo
        items.append({"text": text, "file": f"{i}.wav"})
    (directory / "manifest.json").write_text(__import__("json").dumps({"fragments": items}))


def test_numeros_y_horas_en_palabras():
    assert bank.number_words(35501) == "treinta y cinco mil quinientos uno"
    assert [w for w, _ in bank.tokens("1 hora y 21 minutos")] == ["una", "hora", "y", "veintiún", "minutos"]
    assert [w for w, _ in bank.tokens("vía 2, a las 17:00.")] == ["vía", "dos", "a", "las", "diecisiete", "en", "punto"]


def test_cubre_entero_o_nada(tmp_path):
    make_bank(tmp_path, ["con destino a", "Utiel,", "Utiel.", "vía", "dos.", "con destino"])
    sounds = bank.Bank(tmp_path)
    assert [f.name for f, _ in sounds.plan("Con destino a Utiel, vía 2.")] == ["0.wav", "1.wav", "3.wav", "4.wav"]
    assert [f.name for f, _ in sounds.plan("con destino a Utiel.")] == ["0.wav", "2.wav"]
    assert sounds.plan("con destino a Cheste.") is None


def test_un_perfil_con_banco_une_los_trozos(client, tmp_path, monkeypatch):
    make_bank(tmp_path / "data" / "banks" / "prueba", ["Tren a", "Utiel."])
    monkeypatch.setenv("VOICE_DATA_DIR", str(tmp_path / "data"))
    bank_install.main(["prueba", "--title", "Prueba", "--speaker", "Persona", "--consent"])
    body = {"text": "Tren a Utiel.", "voice": "banco-prueba.es"}
    engine = client.app.state.service.engine
    spoken = []
    original = engine.synthesize
    monkeypatch.setattr(engine, "synthesize", lambda *a: (spoken.append(a[1]), original(*a)))
    made = client.post("/synthesize", json=body).json()
    assert duration(client.get(made["url"]).content, tmp_path) == pytest.approx(0.5 + 0.07 + 0.5 + 0.5, abs=0.02)
    assert client.post("/synthesize", json=body).json()["cached"]
    assert spoken == []  # cubierto entero: Piper no se ejecuta
    other = client.post("/synthesize", json={**body, "text": "Tren a Cheste."})
    assert other.status_code == 200
    assert "Tren a Cheste." in (tmp_path / "data" / "banks" / "prueba" / "faltan.txt").read_text()
    profile = next(p for p in client.get("/voices").json()["profiles"] if p["id"] == "banco-prueba")
    assert profile["clone"].startswith("bank:prueba:") and profile["public"] is False


def test_sin_consentimiento_no_hay_perfil():
    with pytest.raises(SystemExit):
        bank_install.main(["prueba", "--title", "Prueba", "--speaker", "Persona"])


def test_catalan_y_valenciano():
    assert bank.number_words(35501, "ca") == "trenta-cinc mil cinc-cents u"
    assert bank.in_words("8 i 28", "ca") == "vuit i vint-i-vuit"
    assert bank.in_words("8 i 18", "va") == "huit i devuit"
    assert bank.in_words("1 hora i 1 minut", "ca") == "una hora i un minut"
    assert bank.in_words("22 hores i 21 minuts", "va") == "vint-i-dues hores i vint-i-un minuts"
    assert bank.in_words("2 minuts, via 1, 9 hores", "ca") == "dos minuts, via u , nou hores"


def test_cada_banco_es_de_su_idioma(tmp_path):
    make_bank(tmp_path, ["via huit."])
    manifest = tmp_path / "manifest.json"
    manifest.write_text(manifest.read_text().replace("{", '{"language": "va", ', 1))
    assert bank.Bank(tmp_path).plan("Via 8.")
    assert bank.needed(["via 8.", "via 9."], ["Via huit.", "Via deu."], "va") == ({"via 8."}, ["Via deu."])
