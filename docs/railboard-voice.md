# railboard-voice: megafonía sin conexión

## Arquitectura
```
navegador ──► nginx ──► backend (Express) ──► voice:5050 (FastAPI) ──► proceso de inferencia (Piper)
                                                   └── FFmpeg · caché y perfiles en el volumen tts-data
```
El servicio no publica puertos: solo lo ve el backend, que aplica los permisos. El proceso de inferencia se cierra tras `VOICE_IDLE_SECONDS` sin uso, y con él se libera la memoria del modelo.

## Instalación
```bash
make dev-up      # o stg-up; construye y levanta también el servicio de voz
make dev-voices VOICES="eu-maider"   # voces adicionales, sin reiniciar
```
La construcción necesita internet (descarga las voces) y Docker Compose 2.17 o posterior. En ejecución no sale a internet. Variables: ver `.env.docker`.

Sin Docker no hay Voice Studio: el backend sigue usando las voces instaladas con `scripts/install-offline-voices.sh`.

## Perfiles
De serie: Megafonía clásica, Estación moderna, Cercanías, Larga distancia y Estación histórica. Se pueden cambiar (y restaurar) y crear otros. Una pantalla usa un perfil cuando su voz es `piper:<perfil>.<idioma>`; se asigna en Voice Studio → Voz por estación.

## API del servicio
La documentación OpenAPI está en `http://voice:5050/docs` (solo dentro de la red de Docker).

| Método y ruta | Qué hace |
|---|---|
| GET /health | Estado, memoria, cola y latencia |
| GET, POST /voices · PUT, DELETE /voices/{id} | Voces y perfiles |
| POST /synthesize | Texto → audio (original y procesado) |
| POST /announcements/generate | Plantilla o textos, en uno o varios idiomas |
| GET /audio/{id} | Audio, con soporte de rangos |
| GET /cache/stats · DELETE /cache | Caché |

A través del backend (`/admin`): `tts/voices` y `tts/speak` (públicas, para las pantallas), `voice/audio/:id` (pública), `voice/status`, `voice/catalog`, `voice/history` (lectura), `voice/preview` y `voice/announcements` (editor), `voice/profiles` y `voice/cache` (administrador de plataforma).

## Anuncios de ejemplo
Plantillas: `arrival`, `departure`, `platform_change`, `delay`, `cancellation`, `non_stop`, `last_call`, `connections`, `final_station`, `intermediate_stops`.

```bash
curl -X POST http://localhost:5050/announcements/generate -H "Content-Type: application/json" -d '{
  "voice": "moderna", "languages": ["es", "va", "en"], "template": "delay",
  "variables": {"service": "regional", "destination": "València Nord", "delay": 8}
}'
```

En las pantallas, la megafonía automática sigue usando las locuciones de RailBoard (Admin → Voz e idiomas y Locuciones) con la voz del perfil. Las plantillas de esta tabla son las de Voice Studio y la API.

## Mediciones
Medido el 2026-12-24 en un equipo ARM64 de 10 núcleos (Docker), con los límites por defecto (2 CPU, 1 GB, antes de añadir la clonación). Para repetirlas: `python3 voice/scripts/benchmark.py <contenedor>`.

| Medida | Resultado | Objetivo |
|---|---|---|
| Memoria en reposo, sin modelo | 41 MB | < 256 MB |
| Memoria con modelo cargado | 370 MB (259 MB propia) | < 768 MB |
| Pico | 418–466 MB | < 768 MB |
| Primera frase (carga el modelo) | 0,9 s | |
| Frase nueva, mediana | 0,34 s | |
| Desde la caché | 2 ms | |
| 20 peticiones a la vez | 20 correctas | |
| Imagen | unos 2,7 GB con seis voces y el modelo de clonación | |

La imagen AMD64 se ha construido y ha sintetizado una frase (emulada, sin medir rendimiento).

**No medido en Raspberry Pi 5 ni en un mini-PC x86:** ahí las latencias serán mayores.

## Clonar una voz
En Voice Studio → **Clonar voz** (solo administración de la plataforma): nombre, persona que habla, un audio de 20–60 s (mínimo 6 s de habla; WAV, MP3, M4A u OGG; máx. 15 MB) y la casilla de consentimiento.

- Piper genera la frase y el convertidor de OpenVoice V2 (MIT) le cambia el timbre. Todo en local; el modelo va en la imagen.
- Solo se guarda el timbre (`clones/` en el volumen `tts-data`), no la grabación.
- La voz pertenece a la organización en la que se crea. Por defecto solo se usa en Voice Studio; para las pantallas hay que permitirlo, y entonces cualquiera con la dirección puede generar frases con ella, porque su megafonía es pública.
- Al borrarla se elimina el timbre y se vacía la caché. Un navegador puede conservar audios ya descargados.
- Medido en un Mac con 2 CPU: unos 5 s por cada aviso nuevo de 6–7 s, al instante desde la caché; pico de memoria del servicio 1,3 GB con textos de hasta 600 caracteres (límite 2 GB); un texto de 600 caracteres tarda unos 26 s. Sin medir en Raspberry Pi.

## Operación
- **No suena:** mira `docker compose logs voice` y Voice Studio → estado. La pantalla usa mientras tanto la voz del navegador.
- **Cola llena (503):** el backend reintenta unos segundos. Si se repite, sube `VOICE_CPUS` o `VOICE_QUEUE_MAX`.
- **Disco:** la caché se recorta sola al pasar de `VOICE_CACHE_MAX_MB`.
- **Copias:** `make <entorno>-backup` copia solo la base de datos. Los perfiles están en `profiles.json` del volumen `tts-data`: cópialo aparte, junto con `clones/`, si los has personalizado.
- **Pruebas:** `make test-voice`.

## Límites
- El valenciano usa una voz catalana (ver ADR 0001).
- El historial recoge los anuncios hechos en Voice Studio, no la megafonía automática.
- La clonación es experimental: copia el timbre, no el acento, y emborrona algunas consonantes (palabras como «cercanías» o «vía uno va» pueden sonar deformadas).

## Créditos
- `es_ES-sharvard-medium`: entrenada con el corpus Sharvard (CC BY 3.0, University of Edinburgh DataShare). Se usa el hablante masculino.
