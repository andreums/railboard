#!/usr/bin/env bash
# Instala las voces sin conexión de RailBoard (motor Piper + una voz por idioma)
# FUERA del repositorio, en $RAILBOARD_TTS_DIR (por defecto ~/.railboard/tts).
#
#   scripts/install-offline-voices.sh            # instala motor y voces
#   scripts/install-offline-voices.sh es eu      # solo esas voces
#
# El backend las encuentra solo si usas la misma carpeta (variable
# RAILBOARD_TTS_DIR o el valor por defecto). Volver a ejecutarlo no descarga
# de nuevo lo que ya está.
#
# Voces (huggingface.co/rhasspy/piper-voices; cada una ~60 MB):
#   es  es_ES-davefx-medium     ca  ca_ES-upc_ona-medium
#   en  en_US-lessac-medium     fr  fr_FR-siwis-medium
#   eu  eu_ES-antton-medium     (euskera, CC BY 4.0, HiTZ/Aholab)
#   gl  — no hay voz gallega compatible con Piper; se usa el navegador.
set -euo pipefail

TTS_DIR="${RAILBOARD_TTS_DIR:-$HOME/.railboard/tts}"
VOICES_DIR="$TTS_DIR/voices"
VENV="$TTS_DIR/venv"
BASE="https://huggingface.co/rhasspy/piper-voices/resolve/main"
PIPER_VERSION="1.3.0"

# (sin arrays asociativos: el bash de macOS es la 3.2)
voice_path() {
  case "$1" in
    es) echo "es/es_ES/davefx/medium/es_ES-davefx-medium" ;;
    ca) echo "ca/ca_ES/upc_ona/medium/ca_ES-upc_ona-medium" ;;
    en) echo "en/en_US/lessac/medium/en_US-lessac-medium" ;;
    fr) echo "fr/fr_FR/siwis/medium/fr_FR-siwis-medium" ;;
    eu) echo "eu/eu_ES/antton/medium/eu_ES-antton-medium" ;;
    *) echo "" ;;
  esac
}

# Python 3.10–3.13 (onnxruntime aún no publica paquetes para versiones más nuevas)
pick_python() {
  for p in python3.13 python3.12 python3.11 python3.10 /opt/homebrew/bin/python3.13 /opt/homebrew/bin/python3.12 python3; do
    if command -v "$p" >/dev/null 2>&1; then
      v=$("$p" -c 'import sys; print(sys.version_info[0]*100+sys.version_info[1])')
      if [ "$v" -ge 310 ] && [ "$v" -le 313 ]; then echo "$p"; return 0; fi
    fi
  done
  return 1
}

mkdir -p "$VOICES_DIR"

if [ ! -x "$VENV/bin/python" ]; then
  PY=$(pick_python) || { echo "Necesitas Python 3.10–3.13 (p. ej. brew install python@3.13)." >&2; exit 1; }
  echo "→ Creando entorno Python en $VENV con $PY"
  "$PY" -m venv "$VENV"
fi
if ! "$VENV/bin/python" -c "import piper" >/dev/null 2>&1; then
  echo "→ Instalando piper-tts $PIPER_VERSION"
  "$VENV/bin/pip" install -q --upgrade pip
  "$VENV/bin/pip" install -q "piper-tts==$PIPER_VERSION"
fi

if [ $# -gt 0 ]; then langs="$*"; else langs="es ca en fr eu"; fi

for lang in $langs; do
  path=$(voice_path "$lang")
  if [ -z "$path" ]; then echo "  · $lang: sin voz Piper disponible, se omite"; continue; fi
  name=$(basename "$path")
  for ext in onnx onnx.json; do
    out="$VOICES_DIR/$name.$ext"
    if [ -s "$out" ]; then continue; fi
    echo "→ Descargando $name.$ext"
    curl -fL --retry 3 -o "$out.part" "$BASE/$path.$ext"
    mv "$out.part" "$out"
  done
  echo "  ✓ $lang: $name"
done

echo
echo "Voces instaladas en $VOICES_DIR"
echo "Reinicia el backend; aparecerán en Admin → Voz e idiomas como «Sin conexión (servidor)»."
