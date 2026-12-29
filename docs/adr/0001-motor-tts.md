# ADR 0001 — Motor de síntesis de voz

- **Estado:** aceptada
- **Fecha:** 2026-12-24

## Contexto
La megafonía tiene que funcionar sin conexión y sin APIs de pago, en equipos modestos (Raspberry Pi 5, mini-PC), en AMD64 y ARM64 y sin GPU.

## Decisión
**Piper** sobre ONNX Runtime (CPU), en un servicio propio (`railboard-voice`) detrás de la interfaz `VoiceEngine` (`voice/app/engines.py`). Otro motor se añade implementando esa interfaz, sin tocar el backend de RailBoard.

## Alternativas
No se han instalado ni medido aquí; la comparación viene de su documentación y del planteamiento inicial.

| Motor | Ventaja | Por qué no ahora |
|---|---|---|
| Kokoro | Ligero y natural | Sin catalán/valenciano ni euskera |
| Matxa-TTS (Aina) | Catalán con varios acentos, ONNX | Candidato a segundo motor para el valenciano; sin evaluar |
| OpenVoice, XTTS v2, F5-TTS | Clonación de voz | Mucho más pesados; XTTS v2 y los pesos de F5-TTS limitan el uso comercial |

## Licencias
- El paquete `piper-tts` es **GPL-3.0-or-later**. Va en su propia imagen y RailBoard (MIT) solo habla con él por HTTP. Quien redistribuya esa imagen debe cumplir la GPL. No es asesoramiento legal.
- Voces (según su ficha en `rhasspy/piper-voices`, consultada en la fecha de este ADR):

| Voz | Datos de entrenamiento |
|---|---|
| es_ES-davefx | CC0 |
| es_ES-sharvard | CC BY 3.0 |
| ca_ES-upc_ona, ca_ES-upc_pau | CC BY-SA 3.0 ES |
| en_GB-cori | CC BY 4.0 (Hi-Fi TTS) |
| fr_FR-siwis | CC BY 4.0 |
| eu_ES-antton, eu_ES-maider | CC BY 4.0 |

`en_US-lessac` se ha retirado: su licencia es la del Blizzard Challenge 2013, pensada para investigación. Si añades otra voz, lee antes su ficha (hay voces no comerciales, como `en_GB-alan`).

## Valenciano
No existe una voz Piper valenciana. Se usa una voz catalana con los textos en valenciano, y la interfaz lo dice («voz catalana»). La pronunciación no es la valenciana.

## Personalización y clonación
- Los perfiles cambian velocidad, pausas, tono, volumen, pronunciaciones y efectos. **No es clonación**: el timbre es el del modelo. La clonación es aparte (ver abajo).
- **Clonación (2026-12-24):** Piper seguido del convertidor de timbre de OpenVoice V2 (MIT, código y pesos). Se conservan pronunciaciones, idiomas, efectos y caché. Se descartan Chatterbox (varios GB, lento en CPU, puede alterar palabras) y XTTS/F5-TTS (sin uso comercial). El acento sigue siendo el de la voz base.
- Para una voz propia de más calidad hay que entrenar un modelo Piper fuera de este servicio (el contenedor no lleva dependencias de entrenamiento), copiarlo al volumen y marcar el perfil como voz propia, con consentimiento, fecha y referencia. Todo el audio queda etiquetado como sintético (metadatos del WAV y cabecera `X-Synthetic-Voice`).
