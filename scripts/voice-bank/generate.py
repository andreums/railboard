"""Genera los trozos de un banco de locuciones con Qwen3-TTS (lo lanza run.sh dentro de un contenedor).

/b (carpeta de la voz): referencia.wav, referencia.txt (lo que dice, palabra por palabra) y catalogo.json.
Escribe trozos/, manifest.json y revisar.html. Se puede parar y relanzar: lo ya generado no se repite.
Para rehacer un trozo, borra su WAV.
"""
import argparse
import hashlib
import html
import importlib.util
import json
import os
import re
import time
from pathlib import Path

import numpy as np
import soundfile as sf
import torch

spec = importlib.util.spec_from_file_location("bank", "/bank.py")
bank = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bank)

parser = argparse.ArgumentParser()
parser.add_argument("--groups", help="solo estos grupos, separados por comas")
parser.add_argument("--limit", type=int, help="como mucho estos trozos nuevos")
parser.add_argument("--hours", type=float, help="parar pasado este tiempo")
parser.add_argument("--used", action="store_true", help="solo lo que dicen hoy los avisos de tus pantallas")
parser.add_argument("--speech", help="idioma que se le indica al modelo (Spanish, Auto…)")
args = parser.parse_args()

root = Path("/b")
reference = (root / "referencia.txt").read_text(encoding="utf-8").strip()
catalogue = json.loads((root / "catalogo.json").read_text(encoding="utf-8"))
if args.groups:
    catalogue = [i for i in catalogue if i["group"] in args.groups.split(",")]
# El catálogo de catalán o valenciano lleva «lang» en cada entrada; el de castellano, no.
language = next((i["lang"] for i in catalogue if i.get("lang")), "es")
# Qwen no admite catalán: se le deja adivinar el idioma del texto.
speech = args.speech or ("Spanish" if language == "es" else "Auto")
if args.used:
    texts_path = root / "textos.json"
    if texts_path.is_file():  # los trozos con los que se montan de verdad los avisos de hoy
        wanted, uncovered = bank.needed([i["text"] for i in catalogue], json.loads(texts_path.read_text(encoding="utf-8")), language)
        catalogue = [i for i in catalogue if i["text"] in wanted]
        print(f"{len(uncovered)} avisos no se pueden montar ni con todo el catálogo", flush=True)
    else:
        catalogue = [i for i in catalogue if i.get("uses")]
(root / "trozos").mkdir(exist_ok=True)


# Siglas sueltas que el modelo no sabe leer (se atasca y genera medio minuto de ruido).
SPOKEN = {"es": {"CV": "ce uve"}, "ca": {"CV": "ce ve"}, "va": {"CV": "ce ve"}}


def file_of(text):
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower())[:40].strip("-")
    return f"trozos/{slug}-{hashlib.sha1(text.encode()).hexdigest()[:8]}.wav"


def trim(y):
    on = np.flatnonzero(np.abs(y) > 0.006)
    if not len(on):
        return None
    y = y[max(on[0] - 200, 0):on[-1] + 1200].copy()
    n = min(240, len(y) // 2)
    y[:n] *= np.linspace(0, 1, n)
    y[-n:] *= np.linspace(1, 0, n)
    return np.clip(y * 0.1 / np.sqrt(np.mean(y ** 2)), -0.95, 0.95)


def publish(suspect):
    """manifest.json (lo que usa el servicio) y revisar.html (para oírlo y detectar fallos)."""
    done = [i for i in catalogue_all if (root / file_of(i["text"])).is_file()]
    temp = root / "manifest.tmp"
    # «sha» hace que rehacer un trozo cambie la revisión del banco y no se sirva el audio antiguo de la caché
    header = {} if language == "es" else {"language": language}
    temp.write_text(json.dumps({**header, "fragments": [{"text": i["text"], "file": Path(file_of(i["text"])).name,
                                                "sha": hashlib.sha1((root / file_of(i["text"])).read_bytes()).hexdigest()[:12]} for i in done]},
                               ensure_ascii=False), encoding="utf-8")
    temp.replace(root / "manifest.json")
    rows = sorted(done, key=lambda i: i["text"] not in suspect)
    page = "".join(f'<tr><td>{"⚠️" if i["text"] in suspect else ""}</td><td>{html.escape(i["group"])}</td><td>{html.escape(i["text"])}</td>'
                   f'<td><audio controls preload="none" src="{file_of(i["text"])}"></audio></td><td><code>{file_of(i["text"])}</code></td></tr>' for i in rows)
    (root / "revisar.html").write_text(f'<!doctype html><meta charset="utf-8"><title>Trozos</title><p>Si un trozo suena mal, borra su archivo y vuelve a lanzar run.sh.<table border="1" cellpadding="4">{page}</table>', encoding="utf-8")


def keep(source):
    """El banco instalado son los WAV y el manifest en una sola carpeta."""
    target = root / "banco"
    target.mkdir(exist_ok=True)
    for item in source:
        src, dst = root / file_of(item["text"]), target / Path(file_of(item["text"])).name
        if src.is_file() and (not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime):
            dst.write_bytes(src.read_bytes())
    (target / "manifest.json").write_bytes((root / "manifest.json").read_bytes())


catalogue_all = json.loads((root / "catalogo.json").read_text(encoding="utf-8"))
suspect_path = root / "sospechosos.json"
suspect = set(json.loads(suspect_path.read_text())) if suspect_path.is_file() else set()
# Última semilla usada por trozo: al rehacer uno se prueban otras, no saldría distinto con las mismas.
tries_path = root / "intentos.json"
tries = json.loads(tries_path.read_text()) if tries_path.is_file() else {}
pending = [i for i in catalogue if not (root / file_of(i["text"])).is_file()]
print(f"{len(catalogue)} trozos, {len(pending)} pendientes", flush=True)
if args.limit:
    pending = pending[: args.limit]

if pending:
    torch.set_num_threads(int(os.environ.get("THREADS") or 8))
    from qwen_tts import Qwen3TTSModel

    model = Qwen3TTSModel.from_pretrained("/model", device_map="cpu", dtype=torch.float32)
    prompt = model.create_voice_clone_prompt(ref_audio=str(root / "referencia.wav"), ref_text=reference, x_vector_only_mode=False)
started = time.time()
for n, item in enumerate(pending, 1):
    text = item["text"]
    say = SPOKEN[language].get(text) or bank.in_words(text, language)
    # Más largo: probablemente ha inventado o repetido algo. Más corto: se ha comido algo.
    low, high = len(say) * 0.045, len(say) * 0.09 + 0.9
    best = score = None
    first = tries.get(text, 0) + 1
    for seed in range(first, first + 3):
        torch.manual_seed(seed)
        tries[text] = seed
        wavs, rate = model.generate_voice_clone(text=say, language=speech, voice_clone_prompt=prompt, max_new_tokens=400)
        y = trim(wavs[0])
        if y is None:
            continue
        seconds = len(y) / rate
        off = max(low - seconds, seconds - high, 0)
        if score is None or off < score:
            best, score = y, off
        if off == 0:
            break
    if best is None:
        print("sin audio:", text, flush=True)
        continue
    temp = root / "trozos/.nuevo.wav"
    sf.write(temp, best, rate)
    temp.replace(root / file_of(text))
    suspect.discard(text)
    if score:
        suspect.add(text)
    eta = (time.time() - started) / n * (len(pending) - n) / 3600
    print(f"{n}/{len(pending)} [{item['group']}] {text!r} {len(best) / rate:.1f} s, quedan {eta:.1f} h", flush=True)
    if n % 20 == 0:
        suspect_path.write_text(json.dumps(sorted(suspect), ensure_ascii=False), encoding="utf-8")
        publish(suspect)
    tries_path.write_text(json.dumps(tries, ensure_ascii=False), encoding="utf-8")
    if args.hours and time.time() - started > args.hours * 3600:
        break

suspect_path.write_text(json.dumps(sorted(suspect), ensure_ascii=False), encoding="utf-8")
publish(suspect)
keep(catalogue_all)
print(f"hecho; {len(suspect)} para revisar", flush=True)
