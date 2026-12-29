"""Bancos de locuciones: avisos montados uniendo trozos pregenerados (como la megafonía real).

Un banco es una carpeta `banks/<nombre>/` con `manifest.json` ({"fragments": [{"text", "file"}]}) y sus WAV.
El aviso se cubre entero con trozos o no se usa: nunca se mezclan dos voces en una frase. Los textos
sin cubrir quedan en `faltan.txt`, para generarlos después.

Un perfil usa un banco con `clone = "bank:<nombre>:<revisión>"`, así que hereda las reglas de una voz
clonada (consentimiento, organización y permiso para las pantallas). Solo castellano.
"""
import hashlib
import json
import re
import struct
import unicodedata
import wave

PREFIX = "bank:"
PAUSE = {"": 0.07, ",": 0.22, ":": 0.2, ".": 0.5}
MAX_MISSES = 500

_UNITS = ("cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho "
          "diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve").split()
_TENS = {3: "treinta", 4: "cuarenta", 5: "cincuenta", 6: "sesenta", 7: "setenta", 8: "ochenta", 9: "noventa"}
_HUNDREDS = ("", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos")


def number_words(n):
    """0–999999 en castellano."""
    if n < 30:
        return _UNITS[n]
    if n < 100:
        tens, unit = divmod(n, 10)
        return _TENS[tens] + (f" y {_UNITS[unit]}" if unit else "")
    if n == 100:
        return "cien"
    if n < 1000:
        hundreds, rest = divmod(n, 100)
        return _HUNDREDS[hundreds] + (f" {number_words(rest)}" if rest else "")
    thousands, rest = divmod(n, 1000)
    head = "mil" if thousands == 1 else f"{number_words(thousands).replace('veintiuno', 'veintiún').replace(' y uno', ' y un')} mil"
    return head + (f" {number_words(rest)}" if rest else "")


def in_words(text):
    """Las horas y cifras, en palabras (lo que se dice y con lo que se comparan los trozos)."""
    text = re.sub(r"(\d{1,2}):(\d{2})", lambda m: f"{int(m[1])} {int(m[2]) if int(m[2]) else 'en punto'}", text)
    # «1 hora», «21 minutos» → «una hora», «veintiún minutos»
    text = re.sub(r"(\d{1,6})(?=\s+(hora|minuto)s?\b)",
                  lambda m: re.sub(r"uno$", "una" if m[2] == "hora" else "un", number_words(int(m[1]))).replace("veintiun", "veintiún") if int(m[1]) % 10 == 1 and int(m[1]) % 100 != 11 else m[1], text)
    text = re.sub(r"\d{1,6}", lambda m: f" {number_words(int(m[0]))} ", text)
    return " ".join(text.split())


def tokens(text):
    """Texto → [(palabra, puntuación que la sigue)]."""
    text = in_words(text)
    out = []
    for word, mark in re.findall(r"([^\W_]+)|([.,:;!?])", unicodedata.normalize("NFC", text).lower()):
        if word:
            out.append((word, ""))
        elif out:
            mark = {";": ",", "!": ".", "?": "."}.get(mark, mark)
            out[-1] = (out[-1][0], mark)
    return out


class Bank:
    def __init__(self, directory):
        self.directory = directory
        self.index = {}  # palabras → {puntuación final: archivo}
        try:
            manifest = json.loads((directory / "manifest.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            manifest = {"fragments": []}
        for item in manifest.get("fragments", []):
            parts, file = tokens(item["text"]), directory / item["file"]
            if parts and file.is_file() and file.parent == directory:
                self.index.setdefault(tuple(w for w, _ in parts), {})[parts[-1][1]] = file
        self.longest = max((len(k) for k in self.index), default=0)

    def plan(self, text):
        """[(archivo, pausa posterior)] con el menor número de trozos, o None si no se cubre entero."""
        parts = tokens(text)
        best = [None] * (len(parts) + 1)
        best[len(parts)] = []
        for start in range(len(parts) - 1, -1, -1):
            for end in range(min(len(parts), start + self.longest), start, -1):
                if best[end] is None:
                    continue
                variants = self.index.get(tuple(w for w, _ in parts[start:end]))
                if not variants:
                    continue
                mark = parts[end - 1][1]
                # la entonación de final de frase solo sirve como recambio si no hay otra
                order = (mark, ",", "", ":", ".") if mark != "." else (".", "", ",", ":")
                file = next(variants[m] for m in order if m in variants)
                candidate = [(file, PAUSE[mark]), *best[end]]
                if best[start] is None or len(candidate) < len(best[start]):
                    best[start] = candidate
        return best[0] if parts else None

    def assemble(self, plan, out):
        """Une los trozos (mismo formato) en un WAV."""
        fmt = None
        frames = []
        for file, pause in plan:
            with wave.open(str(file), "rb") as wav:
                current = (wav.getnchannels(), wav.getsampwidth(), wav.getframerate())
                fmt = fmt or current
                if current != fmt:
                    raise ValueError(f"El trozo {file.name} tiene un formato distinto")
                frames.append(wav.readframes(wav.getnframes()))
            frames.append(bytes(int(pause * fmt[2]) * fmt[0] * fmt[1]))
        with wave.open(str(out), "wb") as wav:
            wav.setnchannels(fmt[0])
            wav.setsampwidth(fmt[1])
            wav.setframerate(fmt[2])
            wav.writeframes(b"".join(frames))

    def note_missing(self, text):
        path = self.directory / "faltan.txt"
        try:
            seen = path.read_text(encoding="utf-8").splitlines() if path.is_file() else []
            line = " ".join(text.split())
            if line not in seen and len(seen) < MAX_MISSES:
                path.write_text("\n".join([*seen, line]) + "\n", encoding="utf-8")
        except OSError:
            pass


_loaded = {}


def load(directory):
    """El banco en memoria; se vuelve a leer cuando cambia su manifiesto."""
    try:
        stamp = (directory / "manifest.json").stat().st_mtime_ns
    except OSError:
        return Bank(directory)
    cached = _loaded.get(directory)
    if not cached or cached[0] != stamp:
        cached = _loaded[directory] = (stamp, Bank(directory))
    return cached[1]


def revision(directory):
    return hashlib.sha256((directory / "manifest.json").read_bytes()).hexdigest()[:12]
