## Context
RailBoard ya tiene plantillas de locución y voz por idioma y por estación; se reutilizan.

## Decisions
- Servicio aparte y sin puertos publicados: permisos en el backend y la GPL de Piper separada.
- La inferencia va en un subproceso que se cierra por inactividad, para devolver la memoria.
- Identificador de audio = hash de texto, voz y configuración.
- Un perfil se elige como una voz más (`piper:<perfil>.<idioma>`), sin cambiar la configuración de las estaciones.
- Motor detrás de `VoiceEngine`. Ver `docs/adr/0001-motor-tts.md`.

## Risks / Trade-offs
- Sin voz valenciana: se usa la catalana y se indica.
- Rendimiento sin verificar en Raspberry Pi 5.
