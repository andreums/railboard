<div align="center">

# 🚆 RailBoard

**Paneles de estación y megafonía automática, como en una estación de verdad.**
**Station departure boards and automatic announcements, just like the real thing.**

[Castellano](#-castellano) · [English](#-english)

</div>

---

## 🇪🇸 Castellano

RailBoard convierte cualquier pantalla en un panel de estación y cualquier altavoz en la megafonía de un andén. Salidas y llegadas en tiempo real, más de 20 estilos de panel inspirados en los de ADIF, Renfe, Rodalies, Metrovalencia o las paletas Solari, y avisos por voz que suenan como en una estación de verdad. Todo se gestiona desde un único panel de administración.

Ideal para **maquetas ferroviarias, exposiciones, eventos, museos, escuelas y proyectos de simulación**.

### Por qué RailBoard

| | |
|---|---|
| ⚡ **Tiempo real** | Cada cambio llega a todas las pantallas al instante por WebSocket, sin recargar. |
| 🎛️ **20+ estilos de panel** | TFT y LED de ADIF, LED ámbar, paletas Solari, LED AVE, PAGE Ibérica, Metrovalencia, AESYS, andén, reloj, incidencias, bus/ferri y más. Cada pantalla puede tener el suyo. |
| 🔊 **Megafonía automática** | Avisos con el estilo y las frases de ADIF, en 7 idiomas, que se lanzan solos según el estado de cada tren. |
| 🌍 **7 idiomas** | Castellano, catalán, valenciano, inglés, francés, euskera y gallego, en paneles y en voz. |
| 🏢 **Varias estaciones** | Estaciones, pantallas y organizaciones independientes, con sus usuarios y roles. |
| 🔌 **Voz sin conexión** | Voces del navegador o voces Piper servidas por el propio backend, sin depender de internet. |

### Megafonía que suena a estación

- **Avisos completos:** salida con 5 y 1 minutos de antelación, tren estacionado en vía, salida inmediata, entrando en vía, retraso, cancelación y cambio de vía.
- **Frases al estilo ADIF:** «Atención: tren Media Distancia, procedente de Jaén, destino Madrid. Circula con una demora aproximada de nueve minutos.»
- **Rodalies y regionales de Catalunya:** avisos cortos en catalán y castellano, como «R4 Manresa, via 3» o «R2 Sud Sant Vicenç de Calders, via 7, per Vilanova i la Geltrú».
- **Detalles que importan:** paradas separadas por comas, sectores múltiples («sectores A y B»), «Procedente de X e Y», «Tren corto», «Tren accesible», avisos de billetes no válidos y números leídos con naturalidad («once mil doscientos trece»).
- **Avisos aleatorios** de obras, incidencias e información general, con textos propios y los de fábrica activables a voluntad.
- **Todo editable:** cada frase, en cada idioma, se puede personalizar desde el panel de administración.

### Paneles para cada estilo

Salidas y llegadas, con el nombre de producto correcto (Euromed, Media Distancia, AVE…) y solo la línea en los Cercanías de los LED modernos. Los paneles **Solari** admiten 1, 2 u 8 filas, en salidas o en llegadas, y el resto de estilos se eligen por pantalla desde la configuración.

### Gestión sencilla

- Trenes con operador, tipo, origen, destino, paradas, vía y sectores; reordenación arrastrando y soltando.
- Estados: programado, próxima salida, salida inmediata, entrando en vía, embarque, retrasado, salido, llegado y cancelado.
- Generación de trenes al azar o desde más de 400 rutas españolas, y salida automática por hora.
- Catálogos de operadores, tipos de tren, lugares, iconos y estaciones. **Exporta todos tus logos en un `.zip` y cárgalos en otra instancia.**
- Usuarios, organizaciones, restablecimiento de contraseña por correo, copias de seguridad y registro de auditoría.

### Empieza en minutos

Requiere Node.js ≥ 20 y npm.

```bash
# Backend  → http://localhost:4000
cd backend && npm install
npm run seed      # opcional: datos de ejemplo
npm run dev

# Frontend → http://localhost:5173
cd frontend && npm install
npm run dev
```

- **Administración:** `http://localhost:5173/admin` (usuario inicial `admin`; en producción define su contraseña con `ADMIN_PASSWORD`).
- **Pantalla pública:** `http://localhost:5173/display/<uuid-de-la-estación>`; el enlace aparece en la administración.

### Listo para producción

Despliegue con Docker Compose en tres entornos (`dev`, `stg`, `prod`) y un solo comando:

```bash
make install                # herramientas, dependencias y .env.<ENV>
make dev-up                 # también stg-up; producción: make prod-up CONFIRM=yes
make help                   # todos los comandos
```

El frontend (Nginx) se publica solo en `127.0.0.1:8080`, detrás de un proxy inverso con TLS. Guía completa en [docs/RUNBOOK-VPS.md](docs/RUNBOOK-VPS.md).

### Calidad

Pruebas automatizadas en frontend y backend (`npm test` en cada carpeta) y comprobación de tipos con TypeScript (`npx tsc --noEmit -p .` en `frontend/`).

### Tecnología

React 18 · TypeScript · Vite · Tailwind CSS · Node.js · Express · SQLite (better-sqlite3) · WebSocket · Docker.

### Documentación

[Índice](docs/index.md) · [API](docs/api.md) · [Arquitectura](docs/architecture.md) · [Modelo de dominio](docs/DOMAIN-MODEL.md) · [Funcionalidad](docs/FUNCTIONAL-DOCUMENTATION.md) · [Operación](docs/OPERATIONS.md) · [Seguridad](docs/SECURITY-VPS.md) · [Cambios](CHANGELOG.md)

---

## 🇬🇧 English

RailBoard turns any screen into a station departure board and any speaker into a platform's public address system. Real-time departures and arrivals, more than 20 board styles inspired by ADIF, Renfe, Rodalies, Metrovalencia and the classic Solari split-flap boards, and voice announcements that sound like the real thing. Everything is managed from a single admin panel.

Perfect for **model railways, exhibitions, events, museums, schools and simulation projects**.

### Why RailBoard

| | |
|---|---|
| ⚡ **Real time** | Every change reaches every screen instantly over WebSocket, with no reloads. |
| 🎛️ **20+ board styles** | ADIF TFT and LED, amber LED, Solari split-flap, AVE LED, PAGE Ibérica, Metrovalencia, AESYS, platform, clock, disruptions, bus/ferry and more. Each screen can have its own. |
| 🔊 **Automatic announcements** | ADIF-style phrasing in 7 languages, triggered on their own by each train's status. |
| 🌍 **7 languages** | Spanish, Catalan, Valencian, English, French, Basque and Galician, on boards and in voice. |
| 🏢 **Multi-station** | Independent stations, screens and organizations, with their own users and roles. |
| 🔌 **Offline voice** | Browser voices or Piper voices served by the backend itself, with no internet needed. |

### Announcements that sound like a station

- **Complete coverage:** departure at 5 and 1 minutes ahead, train standing at the platform, immediate departure, arriving, delay, cancellation and platform change.
- **ADIF-style phrasing:** announcements follow the wording of real recordings, with a delay notice, origin, destination and intermediate stops.
- **Rodalies and regional trains of Catalonia:** short announcements in Catalan and Spanish, such as "R4 Manresa, via 3".
- **The details that matter:** stops separated by commas, multiple sectors ("sectors A and B"), "Coming from X and Y", "Short train", "Accessible train", invalid-ticket notices, and numbers read naturally ("eleven thousand two hundred thirteen").
- **Random announcements** about works, incidents and general information, with your own texts and the stock ones switched on or off as you like.
- **Fully editable:** every phrase, in every language, can be customized from the admin panel.

### A board for every style

Departures and arrivals with the right product names (Euromed, Media Distancia, AVE…) and just the line number on modern LED boards for commuter trains. **Solari** boards support 1, 2 or 8 rows, showing departures or arrivals, and every other style is chosen per screen from the settings.

### Easy to manage

- Trains with operator, type, origin, destination, stops, platform and sectors; drag-and-drop reordering.
- Statuses: scheduled, next departure, immediate departure, arriving, boarding, delayed, departed, arrived and cancelled.
- Random train generation or generation from over 400 Spanish routes, plus automatic departure by time.
- Catalogs of operators, train types, places, icons and stations. **Export all your logos as a `.zip` and load them into another instance.**
- Users, organizations, password reset by email, backups and an audit log.

### Up and running in minutes

Requires Node.js ≥ 20 and npm.

```bash
# Backend  → http://localhost:4000
cd backend && npm install
npm run seed      # optional: sample data
npm run dev

# Frontend → http://localhost:5173
cd frontend && npm install
npm run dev
```

- **Admin:** `http://localhost:5173/admin` (initial user `admin`; in production set its password with `ADMIN_PASSWORD`).
- **Public screen:** `http://localhost:5173/display/<station-uuid>`; the link is shown in the admin panel.

### Production ready

Docker Compose deployment across three environments (`dev`, `stg`, `prod`) with a single command:

```bash
make install                # tools, dependencies and .env.<ENV>
make dev-up                 # also stg-up; production: make prod-up CONFIRM=yes
make help                   # all commands
```

The frontend (Nginx) is published only on `127.0.0.1:8080`, behind a TLS reverse proxy. Full guide in [docs/RUNBOOK-VPS.md](docs/RUNBOOK-VPS.md) (in Spanish).

### Quality

Automated tests for frontend and backend (`npm test` in each folder) and TypeScript type checking (`npx tsc --noEmit -p .` in `frontend/`).

### Tech stack

React 18 · TypeScript · Vite · Tailwind CSS · Node.js · Express · SQLite (better-sqlite3) · WebSocket · Docker.

### Documentation

The documentation in `docs/` is written in Spanish: [Index](docs/index.md) · [API](docs/api.md) · [Architecture](docs/architecture.md) · [Domain model](docs/DOMAIN-MODEL.md) · [Features](docs/FUNCTIONAL-DOCUMENTATION.md) · [Operations](docs/OPERATIONS.md) · [Security](docs/SECURITY-VPS.md) · [Changelog](CHANGELOG.md)

---

## Créditos · Credits

Los paneles de paletas Solari derivan de [destinoteca](https://github.com/oierlauzi/destinoteca) (licencia MIT, ver `frontend/src/lib/solari/LICENSE`).
The Solari split-flap boards are derived from [destinoteca](https://github.com/oierlauzi/destinoteca) (MIT license, see `frontend/src/lib/solari/LICENSE`).

## Licencia · License

[MIT](LICENSE) © 2026 Andrés Martínez Soto
