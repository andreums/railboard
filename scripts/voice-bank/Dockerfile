# Generación de bancos de locuciones en tu equipo (no se despliega). Qwen3-TTS en CPU.
FROM python:3.12-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg sox libsox-fmt-all && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir torch torchaudio --index-url https://download.pytorch.org/whl/cpu \
 && pip install --no-cache-dir qwen-tts==0.1.1
ENV PYTHONUNBUFFERED=1
