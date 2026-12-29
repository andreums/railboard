"""Procesado de audio con FFmpeg: efectos de megafonía, señal previa y nivel."""
import math
import re
import struct
import subprocess
import wave
from pathlib import Path

from .engines import EngineError

TARGET_MEAN_DB = -18.0
RATE = 22050


def _run(args):
    result = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-y", *args], capture_output=True, text=True, timeout=60)
    if result.returncode != 0:
        raise EngineError(500, "FFmpeg falló: " + (result.stderr.strip().splitlines() or [""])[-1])
    return result.stderr


def filters(effects, pitch):
    """Cadena de filtros según la configuración (cada efecto se activa por separado)."""
    chain = [f"aresample={RATE}", "aformat=sample_fmts=fltp:channel_layouts=mono"]
    if pitch:
        factor = 2 ** (pitch / 12)
        chain += [f"asetrate={int(RATE * factor)}", f"aresample={RATE}", f"atempo={1 / factor:.5f}"]
    if effects.get("band_filter"):
        low, high = effects["band_filter"]
        chain += [f"highpass=f={int(low)}", f"lowpass=f={int(high)}"]
    if effects.get("equalizer"):
        chain += ["equalizer=f=1800:t=q:w=1.2:g=4", "equalizer=f=350:t=q:w=1:g=-3"]
    if effects.get("compression"):
        chain.append("acompressor=threshold=-20dB:ratio=4:attack=5:release=120:makeup=2")
    if effects.get("distortion"):
        drive = 1 + 3 * effects["distortion"]
        chain += [f"volume={drive:.2f}", "asoftclip=type=tanh", f"volume={1 / drive:.2f}"]
    if effects.get("station_speaker"):
        chain.append("aecho=0.9:0.85:11|17:0.35|0.2")  # reflexiones cortas de una bocina
    if effects.get("reverb"):
        wet = effects["reverb"]
        chain += ["apad=pad_dur=0.6", f"aecho=0.8:0.85:60|137|251:{0.5 * wet:.2f}|{0.35 * wet:.2f}|{0.22 * wet:.2f}"]
    return chain


def write_chime(path):
    """Señal de dos notas (mi–do) generada, sin grabaciones de terceros."""
    frames = []
    for freq, seconds in ((659.25, 0.45), (523.25, 0.75)):
        for i in range(int(RATE * seconds)):
            t = i / RATE
            envelope = min(1.0, t / 0.008) * math.exp(-t * 4)
            value = (math.sin(2 * math.pi * freq * t) + 0.25 * math.sin(4 * math.pi * freq * t)) / 1.25
            frames.append(struct.pack("<h", int(12000 * envelope * value)))
    with wave.open(str(path), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(RATE)
        wav.writeframes(b"".join(frames) + bytes(int(RATE * 0.2) * 2))


def concat(parts, out, gap=0.6):
    """Une varios WAV (de cualquier frecuencia) con una pausa entre ellos."""
    args, chain = [], []
    for i, part in enumerate(parts):
        args += ["-i", str(part)]
        pad = f",apad=pad_dur={gap}" if i < len(parts) - 1 else ""
        chain.append(f"[{i}:a]aresample={RATE},aformat=sample_fmts=s16:channel_layouts=mono{pad}[a{i}]")
    chain.append("".join(f"[a{i}]" for i in range(len(parts))) + f"concat=n={len(parts)}:v=0:a=1[out]")
    _run([*args, "-filter_complex", ";".join(chain), "-map", "[out]", "-f", "wav", str(out)])


def mean_volume(path):
    # Sin los silencios ni la cola de reverberación: si no, las frases cortas saldrían más fuertes.
    chain = "silenceremove=stop_periods=-1:stop_duration=0.1:stop_threshold=-35dB,volumedetect"
    found = re.search(r"mean_volume: (-?[\d.]+) dB", _run(["-i", str(path), "-af", chain, "-f", "null", "-"]))
    return float(found.group(1)) if found else TARGET_MEAN_DB


def process(source, out, effects, pitch=0.0, volume_db=0.0):
    """source → out. La normalización es por nivel medio: loudnorm no es fiable en frases de 1–3 s."""
    work = Path(f"{out}.work.wav")
    chime = Path(f"{out}.chime.wav")
    final = Path(f"{out}.final.wav")
    try:
        _run(["-i", str(source), "-af", ",".join(filters(effects, pitch)), "-c:a", "pcm_f32le", "-f", "wav", str(work)])
        gain = volume_db + (TARGET_MEAN_DB - mean_volume(work) if effects.get("normalize") else 0.0)
        _run(["-i", str(work), "-af", f"volume={gain:.2f}dB,alimiter=limit=0.89:level=false", "-ar", str(RATE), "-c:a", "pcm_s16le", "-f", "wav", str(final)])
        if effects.get("chime"):
            write_chime(chime)
            concat([chime, final], out, gap=0.0)
        else:
            final.replace(out)
    finally:
        for temp in (work, chime, final):
            temp.unlink(missing_ok=True)


SYNTHETIC_NOTE = "Voz sintética generada por railboard-voice"


def tag_synthetic(path):
    """Etiqueta el WAV (bloque LIST/INFO, comentario ICMT) para que el archivo diga que es sintético."""
    text = SYNTHETIC_NOTE.encode("utf-8") + b"\0"
    body = b"INFO" + b"ICMT" + struct.pack("<I", len(text)) + text + (b"\0" if len(text) % 2 else b"")
    with open(path, "r+b") as f:
        f.seek(0, 2)
        if f.tell() % 2:
            f.write(b"\0")
        f.write(b"LIST" + struct.pack("<I", len(body)) + body)
        size = f.tell()
        f.seek(4)
        f.write(struct.pack("<I", size - 8))
