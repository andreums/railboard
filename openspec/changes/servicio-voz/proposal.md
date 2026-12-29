## Why
La megafonía dependía de las voces del navegador o de un Piper metido en la imagen del backend, sin perfiles, efectos ni caché controlable. Hace falta una megafonía realista, sin conexión y en equipos modestos.

## What Changes
- Nuevo microservicio `railboard-voice` (FastAPI, Piper, FFmpeg) detrás del backend.
- Perfiles de megafonía, efectos, plantillas es/va/en, caché, cola e historial.
- Sección Voice Studio en el panel.
- El backend deja de incluir Python y Piper.

## Capabilities
### New Capabilities
- `voz`: síntesis de voz sin conexión para la megafonía.

## Impact
`voice/`, backend (`voiceRoutes.js`, `voiceService.js`, migración 009), frontend (Voice Studio, `tts.ts`, `sw.js`), `docker-compose.yml`, `Makefile`. Imagen nueva de unos 1,7 GB. Piper es GPL-3.0.
