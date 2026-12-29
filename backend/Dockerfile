# La síntesis de voz (Piper) vive en el servicio railboard-voice (ver voice/); aquí no hace falta Python.
FROM node:24-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

COPY . .

# Sin privilegios de root. Los directorios de datos pertenecen al usuario node
# (los volúmenes nuevos heredan estos permisos; si reutilizas volúmenes creados
# con una imagen anterior, ejecuta una vez: chown -R 1000:1000 sobre ellos).
RUN mkdir -p uploads data backups && chown -R node:node /app/uploads /app/data /app/backups
USER node
# Base de datos dentro del directorio de datos (escribible por node y montado como volumen)
ENV DB_PATH=/app/data/data.db

EXPOSE 4000

CMD ["node", "src/index.js"]
