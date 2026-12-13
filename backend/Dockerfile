# Debian (no Alpine): Piper depende de onnxruntime, que no publica paquetes para musl.
FROM node:20-bookworm-slim

# Voces sin conexión (Piper): Python y piper-tts en un entorno propio (/opt/piper).
# Las voces (.onnx) NO van en la imagen: viven en el volumen /app/tts (ver docs/OPERATIONS.md).
# WITH_TTS=0 construye la imagen sin Python ni Piper (unos 300 MB menos).
ARG WITH_TTS=1
ARG PIPER_VERSION=1.3.0
RUN if [ "$WITH_TTS" = "1" ]; then \
      apt-get update \
      && apt-get install -y --no-install-recommends python3 python3-venv curl ca-certificates \
      && python3 -m venv /opt/piper \
      && /opt/piper/bin/pip install --no-cache-dir "piper-tts==$PIPER_VERSION" \
      && rm -rf /var/lib/apt/lists/* ; \
    fi
ENV RAILBOARD_PIPER_PYTHON=/opt/piper/bin/python \
    RAILBOARD_TTS_DIR=/app/tts

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

COPY . .

# Sin privilegios de root. Los directorios de datos pertenecen al usuario node
# (los volúmenes nuevos heredan estos permisos; si reutilizas volúmenes creados
# con una imagen anterior, ejecuta una vez: chown -R 1000:1000 sobre ellos).
RUN mkdir -p uploads data backups tts && chown -R node:node /app/uploads /app/data /app/backups /app/tts
USER node
# Base de datos dentro del directorio de datos (escribible por node y montado como volumen)
ENV DB_PATH=/app/data/data.db

EXPOSE 4000

CMD ["node", "src/index.js"]
