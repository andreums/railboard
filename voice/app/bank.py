"""Bancos de locuciones: avisos montados uniendo trozos pregenerados (como la megafonía real).

Un banco es una carpeta `banks/<nombre>/` con `manifest.json` ({"fragments": [{"text", "file"}]}) y sus WAV.
El aviso se cubre entero con trozos o no se usa: nunca se mezclan dos voces en una frase. Los textos
sin cubrir quedan en `faltan.txt`, para generarlos después.

Un perfil usa un banco con `clone = "bank:<nombre>:<revisión>"`, así que hereda las reglas de una voz
clonada (consentimiento, organización y permiso para las pantallas). Cada banco es de un idioma: castellano (`es`,
el de un manifiesto sin `language`), catalán (`ca`) o valenciano (`va`).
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


_CA_UNITS = "zero u dos tres quatre cinc sis set vuit nou deu onze dotze tretze catorze quinze setze disset divuit dinou".split()
_CA_TENS = ("", "", "vint", "trenta", "quaranta", "cinquanta", "seixanta", "setanta", "vuitanta", "noranta")
_VA_UNITS = "zero u dos tres quatre cinc sis set huit nou deu onze dotze tretze catorze quinze setze dèsset devuit dènou".split()
_VA_TENS = ("", "", "vint", "trenta", "quaranta", "cinquanta", "seixanta", "setanta", "huitanta", "noranta")
_CATALAN = {"ca": (_CA_UNITS, _CA_TENS), "va": (_VA_UNITS, _VA_TENS)}


def _catalan_words(n, units, tens):
    """Igual que spokenNumbers.ts del frontend."""
    if n < 20:
        return units[n]
    if n < 100:
        ten, unit = divmod(n, 10)
        if not unit:
            return tens[ten]
        return f"{tens[ten]}-i-{units[unit]}" if ten == 2 else f"{tens[ten]}-{units[unit]}"
    if n < 1000:
        hundreds, rest = divmod(n, 100)
        head = "cent" if hundreds == 1 else f"{units[hundreds]}-cents"
        return head + (f" {_catalan_words(rest, units, tens)}" if rest else "")
    thousands, rest = divmod(n, 1000)
    head = "mil" if thousands == 1 else f"{_catalan_words(thousands, units, tens)} mil"
    return head + (f" {_catalan_words(rest, units, tens)}" if rest else "")


def number_words(n, language="es"):
    """0–999999 en castellano, catalán o valenciano."""
    if language in _CATALAN:
        return _catalan_words(n, *_CATALAN[language])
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


def in_words(text, language="es"):
    """Las horas y cifras, en palabras (lo que se dice y con lo que se comparan los trozos)."""
    on_the_hour = "en punt" if language in _CATALAN else "en punto"
    text = re.sub(r"(\d{1,2}):(\d{2})", lambda m: f"{int(m[1])} {int(m[2]) if int(m[2]) else on_the_hour}", text)
    if language in _CATALAN:
        def counted(m):
            words = number_words(int(m[1]), language)
            if m[2].startswith("h"):  # «una hora», «vint-i-dues hores»
                return re.sub(r"\bdos$", "dues", re.sub(r"\bu$", "una", words))
            return re.sub(r"\bu$", "un", words)  # «un minut»

        text = re.sub(r"(\d{1,6})(?=\s+(hora|hores|minut|minuts)\b)", counted, text)
        text = re.sub(r"\d{1,6}", lambda m: f" {number_words(int(m[0]), language)} ", text)
        return " ".join(text.split())
    # «1 hora», «21 minutos» → «una hora», «veintiún minutos»
    text = re.sub(r"(\d{1,6})(?=\s+(hora|minuto)s?\b)",
                  lambda m: re.sub(r"uno$", "una" if m[2] == "hora" else "un", number_words(int(m[1]))).replace("veintiun", "veintiún") if int(m[1]) % 10 == 1 and int(m[1]) % 100 != 11 else m[1], text)
    text = re.sub(r"\d{1,6}", lambda m: f" {number_words(int(m[0]))} ", text)
    return " ".join(text.split())


def tokens(text, language="es"):
    """Texto → [(palabra, puntuación que la sigue)]."""
    text = in_words(text, language)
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
        self.language = manifest.get("language", "es")
        for item in manifest.get("fragments", []):
            parts, file = tokens(item["text"], self.language), directory / item["file"]
            if parts and file.is_file() and file.parent == directory:
                self.index.setdefault(tuple(w for w, _ in parts), {})[parts[-1][1]] = file
        self.longest = max((len(k) for k in self.index), default=0)

    def plan(self, text):
        """[(archivo, pausa posterior)] con el menor número de trozos, o None si no se cubre entero."""
        parts = tokens(text, self.language)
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


def needed(fragments, texts, language="es"):
    """Qué fragmentos hacen falta para montar esos avisos, y qué avisos no se pueden montar."""
    bank = Bank.__new__(Bank)
    bank.language, bank.index = language, {}
    for text in fragments:
        parts = tokens(text, language)
        if parts:
            bank.index.setdefault(tuple(w for w, _ in parts), {})[parts[-1][1]] = text
    bank.longest = max((len(k) for k in bank.index), default=0)
    used, uncovered = set(), []
    for text in texts:
        plan = bank.plan(text)
        if plan is None:
            uncovered.append(text)
        else:
            used.update(fragment for fragment, _ in plan)
    return used, uncovered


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
