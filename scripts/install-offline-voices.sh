#!/usr/bin/env bash
# Instala las voces sin conexión de RailBoard (motor Piper + una voz por idioma)
# FUERA del repositorio, en $RAILBOARD_TTS_DIR (por defecto ~/.railboard/tts).
#
#   scripts/install-offline-voices.sh            # instala motor y voces
#   scripts/install-offline-voices.sh es eu      # solo esas voces
#   scripts/install-offline-voices.sh eu eu-maider   # las dos voces en euskera
#   scripts/install-offline-voices.sh --voices-only eu   # solo descarga voces (sin instalar el motor)
#   scripts/install-offline-voices.sh --url https://…/gl_ES-xxx-medium   # una voz Piper de otra fuente
#
# El backend las encuentra solo si usas la misma carpeta (variable
# RAILBOARD_TTS_DIR o el valor por defecto). Volver a ejecutarlo no descarga
# de nuevo lo que ya está.
#
# Voces (huggingface.co/rhasspy/piper-voices; cada una ~60 MB):
#   es  es_ES-davefx-medium     ca  ca_ES-upc_ona-medium
#   es-sharvard  es_ES-sharvard-medium  (castellano, hombre; CC BY 3.0, corpus Sharvard)
#   en  en_GB-cori-medium       (CC BY 4.0)   fr  fr_FR-siwis-medium
#   eu  eu_ES-antton-medium     (euskera, voz masculina, CC BY 4.0, HiTZ/Aholab)
#   eu-maider  eu_ES-maider-medium  (euskera, voz femenina, CC BY 4.0, HiTZ/Aholab)
#   gl  — no hay voz gallega en formato Piper. Las de Proxecto Nós (Celtia, Sabela, Iacia)
#         son checkpoints de Coqui TTS (.pth) y Piper no los carga. Para gallego se usa la
#         voz del navegador/sistema (gl-ES; Microsoft Edge trae Sabela y Roi). Si consigues una
#         voz Piper gallega (.onnx + .onnx.json), instálala con --url.
set -euo pipefail

TTS_DIR="${RAILBOARD_TTS_DIR:-$HOME/.railboard/tts}"
VOICES_DIR="$TTS_DIR/voices"
VENV="$TTS_DIR/venv"
BASE="https://huggingface.co/rhasspy/piper-voices/resolve/main"
PIPER_VERSION="1.9.2"

# (sin arrays asociativos: el bash de macOS es la 3.2)
voice_path() {
  case "$1" in
    es) echo "es/es_ES/davefx/medium/es_ES-davefx-medium" ;;
    es-sharvard) echo "es/es_ES/sharvard/medium/es_ES-sharvard-medium" ;;
    ca) echo "ca/ca_ES/upc_ona/medium/ca_ES-upc_ona-medium" ;;
    en) echo "en/en_GB/cori/medium/en_GB-cori-medium" ;;
    fr) echo "fr/fr_FR/siwis/medium/fr_FR-siwis-medium" ;;
    eu) echo "eu/eu_ES/antton/medium/eu_ES-antton-medium" ;;
    eu-maider) echo "eu/eu_ES/maider/medium/eu_ES-maider-medium" ;;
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

# --voices-only: no instala el motor (Docker lo trae en la imagen; también si RAILBOARD_PIPER_PYTHON está definido).
VOICES_ONLY=0
if [ "${1:-}" = "--voices-only" ]; then VOICES_ONLY=1; shift; fi
if [ -n "${RAILBOARD_PIPER_PYTHON:-}" ]; then VOICES_ONLY=1; fi

if [ "$VOICES_ONLY" = "0" ] && [ ! -x "$VENV/bin/python" ]; then
  PY=$(pick_python) || { echo "Necesitas Python 3.10–3.13 (p. ej. brew install python@3.13)." >&2; exit 1; }
  echo "→ Creando entorno Python en $VENV con $PY"
  "$PY" -m venv "$VENV"
fi
if [ "$VOICES_ONLY" = "0" ] && ! "$VENV/bin/python" -c "import piper" >/dev/null 2>&1; then
  echo "→ Instalando piper-tts $PIPER_VERSION"
  "$VENV/bin/pip" install -q --upgrade pip
  "$VENV/bin/pip" install -q "piper-tts==$PIPER_VERSION"
fi

# Descarga NOMBRE.onnx y NOMBRE.onnx.json desde una URL base (sin extensión).
download_voice() {
  url_base="$1"; name=$(basename "$url_base")
  for ext in onnx onnx.json; do
    out="$VOICES_DIR/$name.$ext"
    if [ -s "$out" ]; then continue; fi
    echo "→ Descargando $name.$ext"
    curl -fL --retry 3 -o "$out.part" "$url_base.$ext"
    mv "$out.part" "$out"
  done
}

# --url BASE: instala una voz Piper de cualquier origen (BASE sin .onnx). El nombre del fichero
# debe seguir el patrón idioma_PAÍS-nombre-calidad (p. ej. gl_ES-nombre-medium).
if [ "${1:-}" = "--url" ]; then
  [ -n "${2:-}" ] || { echo "Uso: $0 --url https://…/gl_ES-nombre-medium" >&2; exit 1; }
  download_voice "${2%.onnx}"
  echo "  ✓ instalada: $(basename "${2%.onnx}")"
  echo "Reinicia el backend; aparecerá en Admin → Voz e idiomas."
  exit 0
fi

if [ $# -gt 0 ]; then langs="$*"; else langs="es es-sharvard ca en fr eu"; fi

for lang in $langs; do
  if [ "$lang" = "gl" ]; then
    echo "  · gl: no existe voz gallega en formato Piper (las de Proxecto Nós son Coqui .pth)."
    echo "        Usa la voz gl-ES del navegador (Edge: Sabela/Roi) o instala una con --url."
    continue
  fi
  path=$(voice_path "$lang")
  if [ -z "$path" ]; then echo "  · $lang: sin voz Piper disponible, se omite"; continue; fi
  download_voice "$BASE/$path"
  echo "  ✓ $lang: $(basename "$path")"
done

echo
echo "Voces instaladas en $VOICES_DIR"
echo "Aparecerán sin reiniciar en Admin → Voz e idiomas como «Sin conexión (servidor)»."
