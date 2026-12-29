# railboard-voice: Piper (CPU) + FFmpeg. Debian porque onnxruntime no publica paquetes para musl.
FROM python:3.12-slim-bookworm AS build
COPY requirements.txt /tmp/requirements.txt
RUN python -m venv /opt/venv && /opt/venv/bin/pip install --no-cache-dir -r /tmp/requirements.txt \
  && /opt/venv/bin/pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch==2.7.1

# Modelo de clonación (OpenVoice V2, solo el convertidor de timbre; MIT), fijado por revisión y suma.
FROM debian:bookworm-slim AS clone-model
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates
RUN mkdir -p /opt/railboard-clone && cd /opt/railboard-clone \
  && base=https://huggingface.co/myshell-ai/OpenVoiceV2/resolve/f36e7edfe1684461a8343844af60babc2efbb727/converter \
  && curl -fsSL --retry 3 -o checkpoint.pth $base/checkpoint.pth && curl -fsSL --retry 3 -o config.json $base/config.json \
  && printf '%s  checkpoint.pth\n%s  config.json\n' 9652c27e92b6b2a91632590ac9962ef7ae2b712e5c5b7f4c34ec55ee2b37ab9e 9dfff60350b8c63f2c664efd92a61b2516efb22671466960f0e5dfebd881fa47 | sha256sum -c

# Voces dentro de la imagen (unos 60 MB cada una). El instalador está en scripts/, fuera de este
# contexto: llega por el contexto adicional «scripts» (ver docker-compose.yml).
FROM debian:bookworm-slim AS voices
ARG TTS_VOICES="es es-sharvard ca en fr eu"
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && mkdir -p /opt/railboard-tts/voices
COPY --from=scripts install-offline-voices.sh /tmp/install-offline-voices.sh
RUN if [ -n "$TTS_VOICES" ]; then \
      RAILBOARD_TTS_DIR=/opt/railboard-tts bash /tmp/install-offline-voices.sh --voices-only $TTS_VOICES ; \
    fi

FROM python:3.12-slim-bookworm AS base
# curl se queda para poder añadir voces con `make <entorno>-voices`
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg curl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && useradd --uid 1000 --create-home tts
COPY --from=build /opt/venv /opt/venv
COPY --from=voices /opt/railboard-tts /opt/railboard-tts
COPY --from=clone-model /opt/railboard-clone /opt/railboard-clone
WORKDIR /srv
COPY app ./app
RUN mkdir -p /app/tts && chown tts:tts /app/tts
USER tts
ENV PATH=/opt/venv/bin:$PATH PYTHONUNBUFFERED=1 \
    VOICE_DATA_DIR=/app/tts VOICE_BUNDLED_DIR=/opt/railboard-tts/voices \
    RAILBOARD_TTS_DIR=/app/tts RAILBOARD_PIPER_PYTHON=/opt/venv/bin/python
EXPOSE 5050
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["python", "-c", "import urllib.request;urllib.request.urlopen('http://127.0.0.1:5050/health')"]
CMD ["python", "-m", "app"]

# make test-voice
FROM base AS test
USER root
COPY requirements-dev.txt /tmp/requirements-dev.txt
RUN pip install --no-cache-dir -r /tmp/requirements-dev.txt
COPY tests ./tests
USER tts
CMD ["python", "-m", "pytest", "-q", "-p", "no:cacheprovider", "tests"]

FROM base AS runtime
