# Guía de operaciones — RailBoard

> **Idioma:** Español
> **Última actualización:** 2026-07-17
> **Stack:** Docker Compose (2 servicios: backend + frontend), SQLite, Nginx

---

## Índice

- [Arquitectura operativa](#arquitectura-operativa)
- [Detección de incidentes](#detección-de-incidentes)
- [Diagnóstico](#diagnóstico)
- [Recuperación](#recuperación)
- [Copias de seguridad](#copias-de-seguridad)
- [Monitorización propuesta](#monitorización-propuesta)
- [Alertas propuestas](#alertas-propuestas)
- [Runbooks](#runbooks)
- [Variables de entorno](#variables-de-entorno)

---

## Arquitectura operativa

```
                     ┌──────────────┐
                     │   Usuario    │
                     │  (navegador) │
                     └──────┬───────┘
                            │ :80
                     ┌──────▼───────┐
                     │   Frontend   │
                     │ (Nginx + SPA)│
                     │   :80        │
                     └──────┬───────┘
                            │ /api /ws
                     ┌──────▼───────┐
                     │   Backend    │
                     │  (Express)   │
                     │   :4000      │
                     └──────┬───────┘
                            │
              ┌─────────────┼─────────────┐
              │             │             │
         ┌────▼────┐  ┌────▼────┐  ┌────▼────┐
         │ data.db │  │ uploads │  │  Logs   │
         │ (SQLite)│  │ (fs)    │  │(stdout) │
         └─────────┘  └─────────┘  └─────────┘
```

- **Health check:** `GET /health` → `{ "ok": true }`
- **Logs:** `console.log` sin estructura (hay que mejorar)
- **Monitorización:** Ninguna
- **Métricas:** Ninguna
- **Alertas:** Ninguna
- **Pipeline de despliegue:** Ninguno

---

## Detección de incidentes

### 1. Servicio caído

```bash
# Comprobar estado de los contenedores
docker compose ps

# Comprobar health check
curl -f http://localhost/health
curl -f http://localhost:4000/health

# Si el contenedor no está healthy
docker compose logs --tail=50 backend
```

### 2. Base de datos corrupta

```bash
# Buscar errores de SQLite
docker compose logs backend | grep -i "sqlite_error\|sqlite_busy"
```

Síntomas: endpoints retornan 500, trenes no se cargan, el admin no puede guardar cambios.

### 3. Disco de subidas lleno

```bash
docker compose exec backend df -h /app/uploads
docker compose exec backend du -sh /app/uploads
docker compose exec backend df -h /app/data
```

Síntomas: subidas fallan, base de datos no puede escribir.

### 4. Frontend no carga

```bash
# Comprobar logs de Nginx
docker compose logs frontend

# Verificar que los archivos de build existen
docker compose exec frontend ls -la /usr/share/nginx/html

# Probar conexión directa al backend
docker compose exec frontend wget -qO- http://backend:4000/health
```

---

## Diagnóstico

### Logs

```bash
# Backend en tiempo real
docker compose logs -f --tail=100 backend

# Frontend (Nginx) en tiempo real
docker compose logs -f --tail=100 frontend

# Últimos N errores
docker compose logs --tail=200 backend
```

### Comprobaciones en caliente

```bash
# Número de trenes en la base de datos
docker compose exec backend node -e "console.log(require('./src/db.js').listTrains().length)"

# Estado de la base de datos
docker compose exec backend node -e "const db=require('./src/db.js'); console.log({trains: db.listTrains().length, operators: db.listOperators().length, places: db.listPlaces().length})"

# Ver configuración actual
docker compose exec backend node -e "console.log(require('./src/db.js').getConfig())"

# Comprobar conexión WebSocket
node -e "
const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost/ws');
ws.on('open', () => { console.log('WS connected'); ws.close(); });
ws.on('error', (e) => console.error('WS error:', e.message));
"
```

### Inspección de red

```bash
# Comprobar que Nginx proxy funciona
curl -sv http://localhost/api/trains 2>&1 | grep -E "HTTP/|content-type"

# Comprobar headers de seguridad
curl -sI http://localhost/health | grep -E "X-Content-Type-Options|X-Frame-Options|Content-Security-Policy"
```

---

## Recuperación

### Reiniciar contenedores

```bash
# Reiniciar solo backend (conserva datos)
docker compose restart backend

# Reiniciar todo (conserva datos)
docker compose restart

# Detener y arrancar de nuevo
docker compose down && docker compose up -d
```

### Restaurar base de datos desde copia

```bash
# 1. Identificar la copia más reciente
docker compose exec backend ls -lt /app/data/backup-*.db

# 2. Detener backend
docker compose stop backend

# 3. Restaurar
docker compose exec backend sh -c "cp /app/data/backup-20260717-120000.db /app/data/data.db"

# 4. Arrancar backend
docker compose start backend
```

### Reset completo (DESTRUCTIVO)

```bash
# Elimina TODOS los datos (DB + uploads)
docker compose down -v
docker compose up --build
```

> ⚠️ Esta operación borra el volumen `db-data` y `uploads`. No se puede deshacer.

### Reseed de datos de demostración

```bash
docker compose exec backend node src/seed.js
```

> ⚠️ `seed.js` borra TODOS los datos existentes antes de crear otros nuevos.

---

## Copias de seguridad

### Manual

```bash
docker compose exec backend sh -c "cp /app/data/data.db /app/data/backup-$(date +%Y%m%d-%H%M%S).db"
```

### Automatización propuesta

Opción A — Script en el host via cron:

```bash
# /etc/cron.hourly/railboard-backup
#!/bin/bash
docker exec railboard-backend sh -c "cp /app/data/data.db /app/data/backup-\$(date +\%Y\%m\%d-\%H\%M\%S).db"

# Mantener solo los últimos 30 backups
docker exec railboard-backend sh -c "ls -t /app/data/backup-*.db | tail -n +31 | xargs rm -f"
```

Opción B — Contenedor sidecar (propuesto para el futuro):

```yaml
services:
  backup:
    image: alpine
    volumes:
      - db-data:/data:ro
      - ./backups:/backups
    entrypoint: |
      sh -c "while true; do
        cp /data/data.db /backups/backup-$(date +%Y%m%d-%H%M%S).db;
        sleep 3600;
      done"
```

---

## Monitorización propuesta

### Health check mejorado

Ampliar `GET /health` para incluir:

```javascript
{
  ok: true,
  db: { connected: true, trainCount: 42 },
  disk: { uploads: "120MB free", data: "800MB free" },
  uptime: 3600
}
```

### Docker healthcheck

Ya configurado en `docker-compose.yml`:

```yaml
healthcheck:
  test: ["CMD", "wget", "--spider", "-q", "http://localhost:4000/health"]
  interval: 30s
  timeout: 5s
  retries: 3
  start_period: 10s
```

### Middleware de errores (propuesto)

Añadir un catch-all error middleware que loguee JSON estructurado:

```javascript
app.use((err, req, res, next) => {
  console.log(JSON.stringify({
    level: "error",
    timestamp: new Date().toISOString(),
    method: req.method,
    path: req.path,
    status: err.status || 500,
    message: err.message,
    stack: process.env.NODE_ENV !== "production" ? err.stack : undefined
  }));
  res.status(err.status || 500).json({ error: "Internal Server Error" });
});
```

### Métricas propuestas (futuro)

| Métrica | Fuente | Para |
|---------|--------|------|
| `trains.count` | DB | Saber cuánta capacidad se usa |
| `ws.connections` | ws.js | Usuarios conectados en tiempo real |
| `http.requests.total` | Middleware | Volumen de tráfico |
| `http.requests.errors` | Middleware | Tasa de error |
| `disk.uploads.free` | df | Espacio disponible para subidas |
| `disk.data.free` | df | Espacio disponible para DB |

---

## Alertas propuestas

| # | Condición | Acción |
|---|-----------|--------|
| 1 | Health check falla 3 veces consecutivas | Reiniciar backend, notificar |
| 2 | Error SQLite en los logs | Comprobar integridad DB, restaurar backup |
| 3 | Espacio en `/app/uploads` < 100 MB | Limpiar archivos antiguos, alertar |
| 4 | Espacio en `/app/data` < 100 MB | Comprimir backups antiguos, alertar |

---

## Runbooks

### 1. Servicio inaccesible

```bash
# 1. Comprobar estado
docker compose ps

# 2. Mirar logs
docker compose logs --tail=50 backend
docker compose logs --tail=50 frontend

# 3. Comprobar puertos
ss -tlnp | grep -E ":80|:4000"

# 4. Reiniciar
docker compose restart

# 5. Si no funciona, reconstruir
docker compose down && docker compose up --build -d
```

### 2. Base de datos corrupta

```bash
# 1. Identificar backups disponibles
docker compose exec backend ls -lt /app/data/backup-*.db

# 2. Detener backend
docker compose stop backend

# 3. Restaurar el backup más reciente
docker compose exec backend sh -c "cp /app/data/backup-$(ls /app/data/backup-*.db | tail -1 | xargs basename) /app/data/data.db"

# 4. Arrancar
docker compose start backend

# 5. Verificar
curl -s http://localhost/api/trains | head -c 100

# 6. Si no hay backup, hacer reseed
docker compose exec backend node src/seed.js
```

### 3. Disco de subidas lleno

```bash
# 1. Ver ocupación
docker compose exec backend du -sh /app/uploads/* | sort -rh

# 2. Eliminar archivos antiguos (>30 días)
docker compose exec backend find /app/uploads -type f -mtime +30 -delete

# 3. Verificar espacio liberado
docker compose exec backend df -h /app/uploads
```

### 4. Frontend muestra página en blanco

```bash
# 1. Comprobar logs de Nginx
docker compose logs frontend

# 2. Verificar build
docker compose exec frontend ls -la /usr/share/nginx/html

# 3. Comprobar que el backend es accesible desde el frontend
docker compose exec frontend wget -qO- http://backend:4000/health

# 4. Reconstruir frontend
docker compose up --build -d frontend

# 5. Comprobar configuración Nginx
docker compose exec frontend cat /etc/nginx/conf.d/default.conf
```

### 5. WebSocket no conecta

```bash
# 1. Comprobar que el backend está healthy
curl -s http://localhost/health

# 2. Verificar configuración Nginx para /ws
docker compose exec frontend cat /etc/nginx/conf.d/default.conf | grep -A 10 "/ws"

# 3. Probar conexión WebSocket directa
node -e "
const WebSocket = require('ws');
const ws = new WebSocket('ws://localhost/ws');
ws.on('open', () => { console.log('OK'); ws.close(); });
ws.on('error', (e) => console.error('ERROR:', e.message));
"

# 4. Comprobar logs del backend para errores WS
docker compose logs backend | grep -i "websocket\|ws"
```

---

## Variables de entorno

| Variable | Valor por defecto | Descripción |
|----------|-------------------|-------------|
| `PORT` | `4000` | Puerto del backend (docker) |
| `DB_PATH` | `/app/data/data.db` | Ruta absoluta a la base de datos SQLite |
| `CORS_ORIGIN` | `http://localhost` | Origen permitido para CORS |
| `ADMIN_PASSWORD` | `railboard` solo en desarrollo | Contraseña del panel. **Obligatoria en producción**: el backend no arranca si falta o vale `railboard` |
| `TRUST_PROXY` | — | Saltos de proxy de confianza (p. ej. `1` detrás de nginx) para que el límite de peticiones use la IP real |
| `API_RATE_LIMIT_MAX` | `600` | Peticiones por minuto e IP al API público `/api` |
| `NODE_ENV` | (vacío) | `production` activa optimizaciones |
| `RATE_LIMIT_MAX` | `300` | Máximo de peticiones por minuto e IP a `/admin` (las lecturas públicas de las pantallas cuentan en `API_RATE_LIMIT_MAX`) |
| `VITE_API_URL` | (vacío) | URL de la API para el frontend |
| `HOST_PORT` | `127.0.0.1:8080` | Puerto publicado del frontend. Solo loopback: el proxy inverso (Caddy) es quien atiende Internet |

---

## Organizaciones y accesos

- **Modelo:** cada tren y display pertenece a una organización. Los usuarios entran con usuario y contraseña y tienen una membresía por organización (`owner`, `admin`, `editor`, `viewer`). El acceso de plataforma (`users.is_platform_admin`) gestiona organizaciones, usuarios y el catálogo común.
- **Organización por defecto:** «Por defecto». No se puede borrar: el arranque la usa para asignar trenes y displays sin propietario.
- **Primer arranque:** si no hay usuarios, se crea `admin` con `ADMIN_PASSWORD`, como administrador de plataforma y owner de la organización por defecto.
- **Cambiar la contraseña de `admin`:** desde *Usuarios* en el panel. Cambiar `ADMIN_PASSWORD` después no modifica el usuario existente.
- **Quedarse sin administradores:** el sistema impide quitar el último administrador de plataforma o el último owner de una organización. Si aun así se llega a cero (por ejemplo, por una edición directa en la base de datos), el arranque promueve al usuario activo más antiguo.

```bash
# Ver organizaciones, miembros y administradores de plataforma
docker compose exec backend node -e "const db=require('./src/db.js').db; console.log(db.prepare('SELECT o.id,o.name,COUNT(m.user_id) miembros FROM organizations o LEFT JOIN organization_members m ON m.organization_id=o.id GROUP BY o.id').all()); console.log(db.prepare('SELECT username FROM users WHERE is_platform_admin=1 AND active=1').all())"

# Trenes o displays sin organización (debería ser 0)
docker compose exec backend node -e "const db=require('./src/db.js').db; console.log(db.prepare('SELECT (SELECT COUNT(*) FROM trains WHERE organization_id IS NULL) trenes, (SELECT COUNT(*) FROM stations WHERE organization_id IS NULL) displays').get())"
```

- **Displays por UUID:** cada display tiene un UUID v4 (`stations.uuid`). Los displays físicos deberían configurarse con la URL por UUID; el id numérico sigue aceptado por compatibilidad.
- **Cabecera:** las rutas de datos requieren `X-Organization-Id`. Sin ella responden 400; sin membresía, 403.

### Registro de auditoría

```bash
# Últimas 50 acciones administrativas (solo administradores de plataforma)
curl -s -u admin:CONTRASEÑA -H "X-Requested-With: railboard" "https://TU-DOMINIO/admin/audit?limit=50"
```

Se registran altas, cambios y borrados de usuarios, organizaciones y membresías. Las contraseñas nunca se guardan.

### Intentos fallidos de acceso

Tras 10 fallos por IP y usuario en 15 minutos, las peticiones de esa pareja responden 429 durante la ventana. El contador vive en memoria: un reinicio del backend lo reinicia.

### Trenes aleatorios: variedad y regiones

Admin → Trenes: «Generar 1 Tren», «Panel completo (8)» y la generación automática usan el mismo generador.

- **Región:** el selector «Región de los trenes aleatorios» (y el de cada display, en Displays → Región de rutas) acepta una **comunidad autónoma**: salen todos los trenes que pasan por ella, sea cual sea su producto (Cercanías, Media Distancia, AVE, Avlo, Iryo, Ouigo…). Antes «Comunitat Valenciana» solo traía las Cercanías de València. La región de cada estación sale de `backend/src/data/estaciones.json`; las estaciones que no están ahí heredan la de su vecina en la línea. Las redes antiguas («Larga Distancia», «Media Distancia»…) siguen en la lista. Si no hay trenes que pasen a la vez por la estación del display y por la región, se usan todos los de la región.
- **Estación del display:** si el display no se llama como una estación real (el «Display 2» por defecto), el tren se coloca en una estación cualquiera de su ruta (de la región, si hay), no siempre en la cabecera. Ponle a tu display el nombre de una estación real para que sus trenes salgan de ella.
- **Variedad por tren:** los AVE/Avant/Iryo/Ouigo suelen ser semidirectos (paran en el 30–75 % de las estaciones), Media Distancia a veces, y las Cercanías paran en todas; algunos servicios son parciales y acaban en una estación intermedia; los números de tren se toman de cualquier posición de la serie de la ruta (antes se agotaban primero los 3–16 de referencia, y cada panel nuevo arrancaba igual); el siguiente en salir lleva a veces «Próxima salida»; más trenes llevan observación.
- **Operadores:** cada ruta pesa 1/√(rutas de su operador), así que Iryo y Ouigo salen sin quitar a Renfe, y un operador ya repetido en el panel pesa algo menos. Medido con 300 trenes en un display de la Comunitat Valenciana: 254 Renfe, 18 históricos, 17 Ouigo y 11 Iryo, porque hay pocas rutas suyas. **Límite de los datos:** solo hay 10 rutas que no son de Renfe (5 de Iryo y 5 de Ouigo, todas con cabecera en Madrid); para más operadores o más corredores hay que añadir sus rutas a `backend/src/data/railboard_routes.json`.
- **Históricos:** los trenes históricos (Estrella, Talgo antiguos…) salen poco (peso 0,15) salvo que elijas la región «Históricos Renfe», donde salen todos con el mismo peso.
- **Estaciones de Portugal y Francia** (Viana do Castelo, Perpignan, Marseille…) no pertenecen a ninguna comunidad: un tren Vigo–Oporto cuenta para Galicia por Vigo, pero no por Oporto.
- **Pronunciación:** la voz dice «Irio» y «Uigo» para Iryo y Ouigo (en pantalla se sigue viendo IRYO y OUIGO). Se aplica en castellano, catalán, valenciano, gallego y euskera; está en `PRONUNCIATIONS` de `frontend/src/lib/tts.ts`.

### Jingles y audios de pre-anuncio por display

Displays → (el display) → «Jingles y audios de pre-anuncio». Tres huecos, cada uno con su audio (OGG, Opus o MP3, hasta 5 MB), que suena justo antes de la voz:

| Hueco | Suena antes de |
|---|---|
| Trenes | embarque, salida, llegada… |
| Incidencias | retrasos, cancelaciones y cambios de vía (si no hay, se usa el de trenes) |
| Avisos generales | línea amarilla, equipajes, prohibido fumar… |

- Se suben y se quitan al momento, sin pulsar «Guardar». Subir otro sustituye al anterior y borra su archivo.
- Tienen prioridad sobre los audios de pre-aviso del tipo de tren, del operador y de la estación (que siguen funcionando si el display no tiene jingle).
- Con varios idiomas suena **una vez**, antes del primero. Si el archivo falla o tarda más de 20 s, la voz sigue igual.
- Se sirven desde `/uploads` como el resto de audios; se valida el contenido real del archivo (no basta la extensión). Guardar la configuración del display desde una pantalla abierta antes no los borra.
- No se pueden poner URLs externas: solo archivos subidos al servidor.

### Mover logos y tipos de tren entre instalaciones

En la instalación de origen (por ejemplo, tu Mac): **Admin → Importación de datos → Exportar logos y tipos (.zip)**. En la de destino (la VPS): **Importar logos (.zip)** con ese archivo.

- El paquete lleva los logos de tipos, los iconos de línea y los logos de operadores, y un `manifest.json` con el código, nombre y color de cada tipo y los nombres de los operadores.
- Al importar se **crean** los tipos y operadores que no existan, con su logo. Los que ya existen solo reciben el logo: no se cambia su nombre ni su color.
- Solo viajan los logos propios (los subidos al servidor). Los logos con una URL externa, los audios de pre-aviso y los trenes no se incluyen. Para los trenes usa `/trains/export`.
- Límites: 25 MB por paquete, 600 archivos, 3 MB por archivo. Solo administradores de plataforma.

### Voces sin conexión: euskera y gallego

Las voces sin conexión usan Piper y se instalan con `scripts/install-offline-voices.sh` en `~/.railboard/tts` (o `RAILBOARD_TTS_DIR`):

```bash
scripts/install-offline-voices.sh eu               # euskera, voz masculina (Antton)
scripts/install-offline-voices.sh eu eu-maider     # y también la femenina (Maider)
```

Cada voz ocupa unos 60 MB. Reinicia el backend y aparecerán en Admin → Voz e idiomas como «Sin conexión (servidor)».

- **Gallego:** no existe una voz gallega en formato Piper. Las de Proxecto Nós (Celtia, Sabela, Iacia) son checkpoints de Coqui TTS (`.pth`) y Piper no las carga. Usa la voz `gl-ES` del navegador o del sistema: Microsoft Edge trae Sabela y Roi (necesitan conexión). Si consigues una voz Piper gallega (`.onnx` y `.onnx.json`), instálala con `scripts/install-offline-voices.sh --url https://…/gl_ES-nombre-medium`.
- **Docker (VPS):** la imagen del backend es ahora Debian con Python y Piper dentro (`WITH_TTS=0` en el `.env` la construye sin ellos, unos 300 MB menos). Las voces no van en la imagen: viven en el volumen `tts-data`. Tras reconstruir (`make prod-build` y `make prod-up CONFIRM=yes`), instala las voces con:

  ```bash
  make prod-voices VOICES="eu eu-maider"     # también dev-voices y stg-voices
  ```

  Descarga las voces al volumen (~60 MB cada una) y reinicia el backend. Sobreviven a reconstrucciones de la imagen.

### Megafonía automática (PWA)

Una pantalla pública anuncia sola los cambios de sus trenes (embarque, retraso, cancelación, cambio de andén) con las plantillas y voces configuradas en el display.

**Activarla:** en el panel, **Displays → (tu display) → Megafonía automática**. Marca el interruptor y elige qué eventos se anuncian. Se guarda por display. Para pruebas, `?megafonia=1` en la URL la fuerza y `?megafonia=0` la silencia sin tocar la configuración.

```
https://TU-DOMINIO/display/<uuid>
```

- **Qué anuncia (cada evento se activa por separado en el display):**
  - **5 min antes de la salida:** «Tren X con destino Y, con paradas en Z, efectuará su salida por vía V, sector S». Si el tren no tiene paradas, usa la plantilla normal de salida.
  - **1 min antes:** «… va a efectuar su salida».
  - **Estado «Próxima salida»:** al poner un tren en ese estado suena al momento el aviso de 5 min. Si ya sonó por reloj, o al revés, no se repite para la misma hora de salida.
  - **Embarque, retraso, cancelación y cambio de vía** (este último con el sector).
- **Avisos generales aleatorios:** en el mismo bloque, «Avisos generales aleatorios» hace sonar de vez en cuando un aviso de estación o andén que no depende de ningún tren: línea amarilla, esperar a que pare el tren, dejar salir antes de entrar, hueco con el andén, no cruzar las vías, vigilar a los niños, equipaje desatendido, conservar el billete, **billete obligatorio**, **prohibido fumar en las instalaciones**, objetos personales, ayuda a personas con movilidad reducida y despedida. Se eligen al azar sin repetir el último, cada X minutos (1–120, ±30 % para que no suene como un reloj), en todos los idiomas del display y con sus voces. Puedes limitarlo a «Andén» o «Estación». Usan la misma cola que los trenes y no pisan un anuncio en curso. Los textos están en `frontend/src/lib/ambientAnnouncements.ts`.
- **Estilo ADIF de las plantillas (es, ca, va):** las plantillas por defecto siguen el Manual de megafonía de Adif (rev. 2, 2019): «AVE Renfe, destino Barcelona Sants, con salida a las 14 horas y 30 minutos, vía 1, sector A». Cada dato va separado por una coma para que la voz haga una pausa. El número de tren **solo se dice en retrasos y cancelaciones** («AVE Renfe 5410, destino Valencia, … queda sin servicio en esta estación»), como indica el manual. Las copias guardadas de las plantillas anteriores (con o sin coma) se actualizan solas; las que hayas personalizado no se tocan. Inglés, francés, euskera y gallego no cambian.
- **Plantillas:** el aviso de 5 min es el tipo «Salida próxima» en Admin → Voz y locuciones; el de 1 min es «A punto de salir». Las plantillas que ya personalizaste se respetan.
- **Displays que ya guardaron la lista de eventos:** conservan la que tenían; marca los dos nuevos (5 min y 1 min) en su configuración.
- **Cómo arrancar:** abre la URL en Chrome o Edge y toca una vez «Toca para activar la megafonía automática». Los navegadores no dejan sonar audio sin un gesto previo.
- **Instalar como PWA:** menú del navegador → «Instalar RailBoard». La app instalada arranca en la última pantalla con megafonía automática y, en Chrome, suele poder sonar sin tocar. Si el navegador lo impide, aparece el botón.
- **Kiosco sin tocar nunca:** lanza Chrome con `--kiosk --autoplay-policy=no-user-gesture-required`.
- **Pantalla encendida:** la página pide mantener la pantalla activa mientras la megafonía funciona.
- **Voz sin conexión:** las frases de las voces del servidor (Piper) se guardan en caché y siguen sonando sin red. Las voces del navegador no necesitan red.
- **Límites:** el audio lo reproduce la página, no el service worker, así que la pestaña o la app tiene que estar abierta. Una plantilla que pide datos a mano no se anuncia sola. Un tren que ya estaba en pantalla al cargar no se anuncia, solo los cambios posteriores.

### Correo y restablecimiento de contraseña

Configura en `.env` (ver `.env.docker`):

- `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`
- `SMTP_USER` = la cuenta de Gmail, `SMTP_PASS` = una **contraseña de aplicación** (no la de la cuenta; requiere verificación en dos pasos)
- `MAIL_FROM` = remitente, `APP_PUBLIC_URL` = URL pública del panel (base de los enlaces)

Sin `SMTP_HOST` el envío queda desactivado y el botón «Restablecer» responde 503.

Uso: en **Usuarios**, añade el correo al usuario y pulsa «Restablecer». El enlace caduca en 1 hora, es de un solo uso y solo se guarda su hash. El endpoint público `POST /admin/auth/reset` tiene límite de 10 intentos fallidos por IP cada 15 minutos.
