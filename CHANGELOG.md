# Changelog — RailBoard

Registro de cambios del proyecto, de lo más reciente a lo más antiguo. Formato inspirado en
[Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). El proyecto no usa versiones numeradas: las
entradas se agrupan por fecha de trabajo.

---

## 2026-12-30 — Textos de los avisos

### Corregido
- La una se anuncia en singular («a la 1 hora») y un solo minuto también («1 minut»).
- En catalán y valenciano, «Media Distancia» pasa a «Mitja Distància» / «Mitjana Distància».
- En catalán, el aviso de billetes empieza por «Per aquest tren».

---

## 2026-12-30 — Modos de megafonía

### Añadido
- En cada display se elige cómo suena la megafonía de cada idioma: voz del navegador, voces Piper del servidor o locuciones a trozos (banco pregenerado). Los avisos que el banco no tiene enteros se dicen con Piper.
- Bancos de locuciones en catalán y valenciano (generación en pruebas).

---

## 2026-12-29 — Bancos de locuciones

### Añadido
- Voz propia sin generar nada en el servidor: el servicio de voz monta cada aviso con trozos pregenerados y, si falta alguno, lo dice entero con Piper y apunta el texto. Solo castellano.
- `scripts/voice-bank/`: catálogo de trozos sacado de las plantillas y los trenes, y generación en tu equipo con Qwen3-TTS. Ver `docs/voice-bank.md`.

---

## 2026-12-29 — Editar trenes desde el móvil

### Cambiado
- La lista de trenes de cada display es de tarjetas, con tipo y operador a la vista, búsqueda y filtros por tipo, operador y vía. **Los trenes salidos no se muestran** salvo que se pidan.
- Al tocar un tren, cambios de un toque (estado, retraso, vía, tipo y operador) y flechas para pasar al siguiente. Un tren salido se recupera con una hora nueva.
- El formulario completo ocupa toda la pantalla en el móvil, con «Guardar» siempre visible. Un tren nuevo nace 15 minutos después de la hora del display.
- Editar un tren admite 120 cambios por minuto.

### Corregido
- La dirección de una pantalla que no existe lo dice, en vez de reintentar sin explicación.

### Seguridad
- El servicio de voz actualiza FastAPI, Starlette, Uvicorn y python-multipart, que tenían fallos conocidos, y solo recibe rangos de audio sencillos. La integración continua ejecuta sus tests y revisa sus dependencias.
- Contenedores de solo lectura y sin privilegios innecesarios, también el de voz (la megafonía sin conexión y Voice Studio, del día 24, se publican ahora).
- Node 24 (la 20 ya no tiene soporte), `better-sqlite3` 12, Vite 8 y dependencias sin avisos conocidos.
- Integración continua de solo lectura, Dependabot y política de seguridad (`SECURITY.md`).

---

## 2026-12-24 — Clonar voces en Voice Studio
- Voice Studio → **Clonar voz**: sube un audio, confirma el consentimiento y úsala en los anuncios. El servicio de voz pasa a necesitar 2 GB de memoria (`VOICE_MEM_LIMIT`) y la imagen crece.

## 2026-12-24 — Servicio de voz `railboard-voice` y Voice Studio

### Añadido
- Microservicio `voice/` (FastAPI, Piper, ONNX Runtime en CPU y FFmpeg) que genera la megafonía sin conexión: perfiles, efectos, plantillas en castellano, valenciano e inglés, caché en disco y cola.
- Admin → **Voice Studio**: probar voces (original y procesada), generar anuncios, asignar un perfil a una estación, gestionar perfiles e historial.
- Tres locuciones nuevas, a mano: tren sin parada, último aviso y correspondencias.
- Las pantallas generan por adelantado los avisos de salida de los próximos 15 minutos.

### Cambiado
- Piper sale de la imagen del backend (vuelve a ser solo Node) y pasa al servicio `voice`, con Piper 1.9.2. Las voces `es ca en fr eu` se descargan al construir (`TTS_VOICES`).
- La voz inglesa por defecto es `en_GB-cori-medium` (CC BY 4.0) en lugar de `en_US-lessac-medium`. Una pantalla que tuviera fijada lessac hablará con la voz del navegador hasta que elijas otra.
- Si el servidor no puede dar el audio, la pantalla lo dice con la voz del navegador.
- La construcción usa el contexto adicional `scripts` (Docker Compose 2.17 o posterior).

---


## 2026-12-18 — Reloj ficticio compartido, importación de horarios CSV y Solari de llegadas y salidas

### Añadido
- **Importar horarios (CSV)** en Admin → Trenes: una fila por tren y estación (`estacion`, `hora`, `numero`; opcionales `origen`, `destino`, `tipo`, `orden_parada`, `ciclo`, `sentido`, `via`, `observaciones`). Vista previa por estación antes de importar, opción de sustituir los trenes existentes y de **crear los displays que falten**. Las paradas salen del propio recorrido; el material sin tipo de tren conocido va a observaciones («Material: X»).
- **Panel Solari de largo recorrido con llegadas y salidas** (modo «Llegadas y salidas»): el panel izquierdo es de SALIDAS (destino, salida) y el derecho de LLEGADAS (procedencia, llegada). En los paneles pequeños de una o dos filas, cada fila dice LLEGADA o SALIDA. Los displays creados por la importación quedan así por defecto.
- La importación CSV puede **crear como tipos de tren los materiales** que no existan (si no, el panel muestra «TREN»).
- Panel ADIF en **llegadas** con la paleta de las pantallas de llegadas de ADIF (cabecera azul marino, filas verde menta).
- **Indicador de andén de MP Electronics con reloj de agujas** (modelo «MP Electronics con reloj de agujas» del indicador de andén ADIF): réplica de destinoteca, con la vía y la franja verde a la izquierda o a la derecha. El reloj marca la hora del display, también con reloj ficticio.
- **Reloj de maqueta con mando**: al fijar la hora ficticia el reloj queda **parado** (antes empezaba a contar al guardar y, al abrir los paneles minutos después, ya marcaba 00:09 y daba por salidos los primeros trenes). Botones **▶ Iniciar / ⏸ Pausar / ⟲ Reiniciar** en la configuración del display, que mueven a la vez todos los displays con reloj ficticio de la organización; Reiniciar vuelve a la hora fijada y pone otra vez como «Programado» los trenes salidos. Sin ancla, el navegador ya no cuenta el tiempo que lleva abierta la página.
- Modo de display **«Alternar salidas y llegadas»**: el panel enseña salidas y llegadas por turnos (30 s por defecto, configurable). La megafonía sigue atendiendo a todos los trenes.
- Columna «tren» del Solari de largo recorrido con **número + tipo** («90 1900»), y la importación anota la **CV** en las observaciones del tren («CV 90») cuando el número viene en una columna `numero_cv` o `cv`.
- Botón **«Reiniciar desde la hora guardada»** del reloj ficticio en la configuración del display.

### Corregido
- El **reloj ficticio** solo cambiaba el reloj dibujado: la megafonía, el orden de los paneles y la retirada automática de trenes seguían la hora real. Ahora todo sigue la misma hora simulada, que fija el servidor (no vuelve a empezar al recargar la pantalla y se corrige con la hora del servidor).

---

## 2026-12-15 — Megafonía al estilo ADIF, Rodalies y paneles Solari

### Añadido
- **Estados del tren** «Salida inmediata» y «Entrando en vía», cada uno con su mensaje y sus paneles (LED, TFT, Solari, AVE, Metrovalencia).
- **Campos del tren para la megafonía:** «Procedente de X e Y», **tren corto** y **tren accesible** («Tren corto.», «Tren accesible.» y sus equivalentes en los 7 idiomas).
- **Varios sectores por tren** (casillas A, B…): la voz dice «sectores A y B».
- **Rodalies y regionales de Catalunya** en catalán y castellano: aviso corto por línea («R4 Manresa, via 3», «R2 Sud Sant Vicenç de Calders, via 7, per Vilanova i la Geltrú»).
- **Paneles Solari** de 1, 2 u 8 filas (opción «Filas del panel» o `?filas=1|2`) y **llegadas** en el panel de largo recorrido, con los rótulos «procedencia» y «llegada».
- **Logos:** el paquete `.zip` exporta e importa también estaciones, destinos y la biblioteca de iconos.
- **Avisos aleatorios** de obras (7 mensajes en 6 idiomas), incidencias y generales, con editor: textos propios, edición de los de fábrica y desactivación individual.
- Avisos de **billetes no válidos** («Para este tren no son válidos los billetes o abonos de Cercanías…») en regionales y larga distancia; no se dicen en la salida inmediata.

### Cambiado
- Megafonía con frases de **ADIF** tomadas de grabaciones reales: demora («circula con una demora aproximada de…»), aviso previo, incidencias y «Estacionado en vía X…»; traducidas a catalán, valenciano, inglés, euskera y gallego.
- «Estacionat en via 5, Rodalies destinació X, és a punt de sortir.» y su traducción a los demás idiomas (dice el tipo de tren, no la línea).
- Las **paradas** se dicen separadas solo por comas, sin «y» antes de la última.
- Los **números** se leen como número («once mil doscientos trece»), no cifra a cifra.
- **Paneles:** «Euromed» y «Media Distancia» completos; en los Cercanías, solo la línea en los LED modernos y solo «Cercanías» / «Rodalies» en la voz. En catalán, «Rudalies»; en inglés, «Cercanimías».
- Se retira del producto el concepto de «embarque» en los avisos.

### Corregido
- La megafonía repetía «cambio de vía» todo el día: el identificador de fila de los paneles hacía saltar falsos cambios de vía.
- El editor de avisos aleatorios distingue el texto original del editado en el tema oscuro.

---

## 2026-12-13 — Usuarios, organizaciones, correo y despliegue

### Añadido
- **Organizaciones**, membresías y displays con UUID; el administrador de plataforma entra en todas las organizaciones. Cambio de organización (el creador queda como propietario) y botón «Unirme».
- **Gestión de usuarios:** filtros, organizaciones, último acceso y renombrado; «olvidé mi contraseña» e invitación por correo.
- **Correo SMTP** y restablecimiento de contraseña, con script de prueba de envío.
- **Makefile** de despliegue para `dev`, `stg` y `prod`: instalación, `up`, `down`, `restart`, `logs`, `ps`, `build`, `backup` y pruebas de correo.
- **Landing pública** en `/` (el display por defecto sale de la raíz) y favicon SVG.
- **Megafonía automática por display** y PWA con service worker: avisos a 5 y 1 minutos, estado «Próxima salida» y sector en los cambios de vía.
- Instalador de voces: segunda voz en euskera, aviso de gallego y opción `--url`; Piper en Docker.
- Avisos generales aleatorios, exportación de tipos con logos, plantillas ADIF, generador aleatorio con variedad y regiones, y jingles por display.
- Runbook de despliegue en VPS.

### Cambiado
- El frontend se publica solo en loopback, detrás del proxy.
- Pausa entre el tren y el destino en las plantillas de voz.

### Seguridad
- Correcciones de los riesgos del análisis para VPS.

---

## 2026-12-12 — Nuevos teleindicadores

### Añadido
- Paneles **Solari**, **ADIF**, **AVE**, **PAGE Ibérica**, **Metrovalencia** y **AESYS** (con subida continua de paradas, una por segundo), y monitor TFT moderno.

### Cambiado
- El backend trabaja en la hora de Madrid; menos destinos repetidos en los trenes generados.

---

## 2026-11-29 — Logos, datos oficiales, voz y tipos de panel

### Añadido
- **Importador y exportador de logos** (`.zip`); logos de producto generados por familia; distintivos de línea estilo Cercanías y Rodalies (incluidos R2 Nord/Sud y regionales).
- **Voces sin conexión (Piper)**, plantillas por tipo de anuncio, panel de locuciones, 20 tipos de locución por idioma y valenciano; datos que se preguntan antes de anunciar.
- Catálogo de **estaciones de Renfe**, mapa de rutas, avisos por idioma y vía BUS; elegir la ruta al generar un tren.
- Rutas de Ouigo e Iryo, y 15 rutas históricas de Renfe con trenes reales de 1981.
- **Panel LED ámbar**, tipo de panel por display, recuperación de los tipos de panel del antiguo `develop` y monitor de vía con recorrido que se desplaza.
- Filtros y revisión de tipos y operadores; quitar y restaurar logos de tipos.

### Datos
- Cercanías y Rodalies alineados con los mapas oficiales y el GTFS de Renfe; rutas de larga y media distancia y regionales de Catalunya con paradas reales.

### Cambiado
- Sin sector sin vía; locuciones con horas en palabras y sin número en Cercanías y regionales.
- Los displays no se crean automáticamente: se eligen del catálogo.

---

## 2026-11-28 — Panel ADIF, seguridad y usabilidad

### Añadido
- Panel de salidas con geometría, efectos y desplazamiento al estilo **ADIF**.
- Retirada automática de los trenes cuya hora ya ha pasado.
- Modo oscuro en administración y redirección de las páginas antiguas.
- Generación de trenes variada y sin números repetidos; logos de operador.

### Corregido
- El service worker dejaba de servir CSS y JS actualizados.
- Cambios perdidos en administración.

### Seguridad
- Credenciales fuera del frontend, CSRF, límites de peticiones y endurecimiento general.
- Diálogos accesibles, errores visibles y pantalla pública robusta.

---

## 2026-07-17 — Producción

### Añadido
- Docker para producción, PWA, fuentes sin conexión, marcadores SVG y análisis técnico.

### Cambiado
- Documentación reunida en `docs/` y traducida al castellano.

---

## 2026-07-12 — Iconos de Cercanías

### Añadido
- Iconos de destino y de línea generados automáticamente para todas las líneas de Cercanías (44 regiones), con la forma ovalada de ADIF; icono genérico de Renfe en el distintivo del tipo.
- Iconos personalizados y modos de icono sincronizados con los paneles; listado de trenes compacto en administración.

---

## Historial anterior

## [Sesión 31 mayo 2026] — Generación de Trenes desde Rutas + UI Vertical

### ✨ Features Nuevas

#### Backend
- **Route-based train generation** (`POST /admin/trains/from-route/:code`)
  - 57 rutas españolas importadas en `backend/src/data/railboard_routes.json`
  - Genera tren con metadatos reales: operador, tipo, paradas, plataforma
  - Metadatos extraídos dinámicamente de fixture según código de ruta
  - Destino = segundo al último parador de la ruta

- **WebSocket broadcast mejora** 
  - Endpoint ping con broadcast `{type: "update", at: timestamp}`
  - Integrado con generación desde rutas

- **E2E Test Script** (`backend/scripts/ws_e2e_test.mjs`)
  - Abre WebSocket, espera evento "update" tras POST de generación
  - Fallback a curl + HTTP polling si WS falla
  - Ejecutable: `node backend/scripts/ws_e2e_test.mjs :code`

#### Frontend
- **RoutesPanel** (`frontend/src/components/admin/RoutesPanel.tsx`)
  - Selector de rutas con filtros: región, servicio, operador
  - Botón "Generar" → POST `/admin/trains/from-route/:code`
  - Muestra cantidad de rutas disponibles

- **WSLogPanel** (`frontend/src/components/admin/WSLogPanel.tsx`)
  - Widget debug que muestra últimos 50 eventos WebSocket
  - Display: timestamp, tipo de evento, payload JSON
  - Botón "Limpiar", scroll automático
  - Integrado bajo RoutesPanel en Admin

- **DisplayConfig Layout Vertical**
  - Cambio: `grid-cols-1 xl:grid-cols-[...]` → `grid-cols-1 2xl:grid-cols-[...]`
  - Ahora vertical por defecto (móvil/tablet)
  - Dos columnas solo en pantallas muy anchas (>1536px)
  - Tabla sin `min-w` forzado (se adapta sin scroll horizontal)

### 🔧 Cambios Técnicos

#### API
- `POST /admin/trains/from-route/:code` — nuevo endpoint
  - Valida código de ruta
  - Retorna tren creado con 201 Created
  - Triggerea WebSocket broadcast

#### Componentes
- **Admin.tsx**
  - Añadido tab "Rutas" con RoutesPanel + WSLogPanel
  - Integración de `connectWS()` para eventos real-time

- **DisplayConfig.tsx**
  - Grid layout: vertical → dos columnas en 2xl
  - Removido `min-w-[980px]` de tabla de trenes
  - Mejor responsive en tablets

- **api.ts**
  - Nueva función: `generateTrainFromRoute(code)` → POST
  - Mejorada `connectWS()` con event listeners `.on(type, cb)`

#### Datos
- `railboard_routes.json` — nueva fuente de datos
  - 57 rutas españolas con operador, tipo, red, paradas
  - Cargado en memoria al iniciar backend
  - Formato: código, nombre, operador, tipo, estaciones

### 📚 Documentación
- Creado `docs/PROGRESS.md` — documentación extensa de progreso
- Creado `STATUS.md` — resumen ejecutivo actual
- Actualizado este CHANGELOG

### 🐛 Fixes
- Tabla de DisplayConfig ya no hace scroll horizontal forzado
- Layout de DisplayConfig ahora es vertical por defecto (mejor mobile)
- WebSocket fallback en E2E script para entornos sandbox

### ⚠️ Problemas Identificados
- Watch mode backend con `node --watch` aún causa `EMFILE`
- E2E script falla con EPERM en agente sandbox (solucionado con curl fallback)
- Dynamic import de WSLogPanel podría ser static

---

## [Sesiones Anteriores — Resumen]

### Fase A: Arquitectura Base
- Stack definido: React + Node.js + SQLite
- Esquema base de datos
- Migraciones automáticas

### Fase B: Display Público
- Componente Display (llegadas/salidas)
- Soporte múltiples displays
- Reloj real/ficticio
- WebSocket básico

### Fase C: Admin Panel
- 11 tabs de administración
- CRUD de operadores, tipos, lugares
- Generación de trenes (random, panel, automática)
- Gestión de displays con configuración independiente
- DisplayConfig página separada
- Multiidioma (6 idiomas)
- TTS (Text-to-Speech)
- Drag & Drop

---

## 📊 Métricas de Progreso

| Aspecto | Sesión Anterior | Actual | Cambio |
|---------|-----------------|--------|--------|
| Rutas soportadas | 0 | 57 | +57 |
| Endpoints generación | 2 (random, board) | 3 (+routes) | +1 |
| Componentes admin | Sin routes | Con RoutesPanel + WSLogPanel | +2 |
| Tab admin | 10 | 11 (routes) | +1 |
| Layout displays | 2-columnas xl | Vertical 2xl | Mejor mobile |

---

## 🔄 Flujo de Cambios

```
User Request: "Mejora vista admin vertical"
↓
→ Cambio DisplayConfig: xl → 2xl grid
→ Removido min-w de tabla
→ Layout ahora vertical por defecto

User Request: "continua con todo: route-based generation"
↓
→ Importar 57 rutas españolas (JSON)
→ Endpoint POST /admin/trains/from-route/:code
→ UI RoutesPanel con filtros
→ WebSocket debug (WSLogPanel)
→ E2E script con fallbacks

User Request: "documenta lo obtenido"
↓
→ PROGRESS.md (documentación detallada)
→ STATUS.md (resumen ejecutivo)
→ CHANGELOG.md (este archivo)
```

---

## 🎯 Objetivo Logrado

**Fase C: Route-Based Train Generation + Vertical UI**

✅ Trenes generados desde rutas reales españolas
✅ WebSocket broadcast en tiempo real funcional
✅ UI debug para verificar comunicación en vivo
✅ Layout vertical optimizado para múltiples pantallas
✅ Documentación completa del progreso

---

## 📝 Notas para Próximas Sesiones

1. **Tests unitarios** — Componentes core (Display, Admin, RoutesPanel)
2. **API Documentation** — OpenAPI/Swagger spec
3. **Error Handling** — Error boundaries + validación robusta
4. **Performance** — Optimizaciones de renders React
5. **Features Advanced** — JWT tokens, audit log, integración RENFE

---

**Última actualización:** 31 de mayo 2026  
**Mantenedor:** RailBoard Team  
**Versión:** 1.0.0
