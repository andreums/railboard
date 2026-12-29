#!/usr/bin/env bash
# Genera (o continúa) el banco de una voz.   scripts/voice-bank/run.sh <carpeta-de-la-voz> [--groups …] [--limit N] [--hours H]
# En la carpeta: referencia.wav, referencia.txt y catalogo.json (ver docs/voice-bank.md).
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
voice=$(cd "${1:?falta la carpeta de la voz}" && pwd); shift
model=${QWEN_MODEL_DIR:-$HOME/.cache/railboard-qwen}
for f in referencia.wav referencia.txt catalogo.json; do [ -f "$voice/$f" ] || { echo "Falta $voice/$f"; exit 1; }; done
docker build -q -t railboard-voice-bank "$here" >/dev/null
if [ ! -f "$model/model.safetensors" ]; then
  echo "Descargando Qwen3-TTS 0.6B (unos 2,5 GB, Apache 2.0) desde Hugging Face a $model"
  mkdir -p "$model"
  docker run --rm --user "$(id -u)" -e HOME=/tmp -v "$model":/model railboard-voice-bank \
    python -c "from huggingface_hub import snapshot_download as d; d('Qwen/Qwen3-TTS-12Hz-0.6B-Base', local_dir='/model')"
fi
# Sin red: las grabaciones no salen del equipo.
docker run --rm --init --network none --user "$(id -u)" -e HOME=/tmp -e THREADS="${THREADS:-8}" \
  -v "$model":/model:ro -v "$voice":/b \
  -v "$here/generate.py":/generate.py:ro -v "$here/../../voice/app/bank.py":/bank.py:ro \
  railboard-voice-bank python -W ignore /generate.py "$@"
