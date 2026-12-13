# Análisis de seguridad para despliegue en VPS

> **Fecha:** 2026-12-13
> **Alcance:** backend (Express + SQLite), frontend (SPA + Nginx), Docker Compose, cambios de usuarios y organizaciones (`permisos-organizaciones`) y runbook de VPS.
> **Método:** lectura del código y pruebas HTTP contra una instancia local con datos de prueba. `npm audit` sobre dependencias de producción.
> **Estado:** análisis. No se ha cambiado código.

## Estado de las correcciones (2026-12-13)

| # | Riesgo | Estado | Cómo |
|---|---|---|---|
| 1 | Lectura pública entre organizaciones por id numérico | **Corregido** | Sin sesión, tablero, configuración y trenes solo por UUID; el listado público no expone `organization_id` ni ids internos. Pruebas en `security.integration.test.js`. |
| 2 | Límite de peticiones con la IP del proxy | **Corregido en configuración** | Nginx toma la IP real de `X-Forwarded-For` de Caddy (`set_real_ip_from`, `real_ip_recursive off`). `TRUST_PROXY=1` se mantiene. **Pendiente de verificar** en la VPS real con dos IPs. |
| 3 | Dependencias vulnerables | **Corregido** | `npm audit --omit=dev`: 0 vulnerabilidades en backend y frontend. react-router 7 (sin `future` en `BrowserRouter`). Tests y build en verde. |
| 4 | Fuerza bruta | **Corregido** | Tras 10 fallos por IP y usuario en 15 min, 429. Se apoya en la IP real del punto 2. |
| 5 | Promoción automática a administrador | **Corregido** | Se elimina. Aviso en logs y script explícito `src/scripts/grant-platform-admin.js`. |
| 6 | Listado público con ids internos | **Corregido** | Ver punto 1. |
| 7 | Servicios visibles entre organizaciones | **Corregido** | `GET /services` y sus detalles solo muestran servicios con paradas en displays de la organización activa. Los servicios sin paradas no son visibles para ninguna organización. |
| 8 | Sin auditoría | **Corregido** | Tabla `audit_log` (migración 006). Se registran altas, cambios y borrados de usuarios, organizaciones y membresías, sin contraseñas. Consulta: `GET /admin/audit` (solo plataforma). |
| 9 | Contraseña mínima | Sin cambios | Mínimo 8. Recomendado subirlo a 12 para plataforma. |
| 10 | WebSocket sin autenticación | Sin cambios | Verificado: solo envía avisos de tipo sin datos de negocio. |

**Impacto operativo:** las pantallas físicas que se configuraron con la URL por id numérico (`/display/1`) tienen que cambiarse a la URL con UUID (`/display/<uuid>`). El panel ya genera la URL correcta.

## Análisis original

## Resumen

| # | Gravedad | Hallazgo | ¿Bloquea la publicación? |
|---|---|---|---|
| 1 | Alta | Trenes y tableros de **cualquier organización** legibles sin credenciales con el `station_id` numérico | **Sí** |
| 2 | Alta | Límite de peticiones basado en una IP incorrecta detrás de Caddy + Nginx | **Sí** (configuración) |
| 3 | Alta | Dependencias con vulnerabilidades críticas y altas (backend y frontend) | **Sí** |
| 4 | Media | Fuerza bruta contra contraseñas sin límite específico ni bloqueo | Recomendado |
| 5 | Media | `ensureOrganizationData` promueve a un usuario a administrador de plataforma sin aviso | Recomendado |
| 6 | Media | Listado público de displays con `organization_id` e ids internos | Recomendado |
| 7 | Media | Usuarios autenticados de una organización pueden leer servicios de otras | Recomendado |
| 8 | Media | Sin registro de auditoría de acciones administrativas | Recomendado |
| 9 | Baja | Política de contraseñas mínima (8 caracteres, sin comprobaciones) | No |
| 10 | Baja | WebSocket sin autenticación (solo emite avisos de cambio) | No |

Lo que ya está bien (auditoría de noviembre y revisión de hoy): `ADMIN_PASSWORD` obligatoria en producción, contenedores sin root, CSP y cabeceras de seguridad en Nginx, `X-Requested-With` obligatorio en escrituras (CSRF), subidas validadas por contenido, scrypt para contraseñas, comprobación de membresía en cada petición de datos, cambios de membresía y desactivaciones efectivos de inmediato.

---

## 1. Lectura pública de datos de todas las organizaciones (Alta)

**Qué pasa.** Las rutas públicas aceptan el id numérico interno del display. Sin cabeceras de sesión devuelven los trenes, el tablero y la configuración de cualquier display, pertenezca a la organización que pertenezca.

**Cómo lo comprobé** (sin credenciales, sobre la instancia de prueba):

```bash
curl -s "http://localhost:4000/admin/trains?station_id=1"   # → 22 trenes, organization_id 1
curl -s "http://localhost:4000/api/stations/1/board"        # → tablero con horas y destinos
curl -s "http://localhost:4000/admin/stations/1/config"     # → 200 con la configuración
curl -s "http://localhost:4000/admin/trains"                # → 401 (correcto)
```

El `station_id` es un entero secuencial, así que basta con recorrerlo para leer todos los displays del sistema. Esto contradice el objetivo del cambio de organizaciones (aislar datos entre organizaciones).

**Recomendación.**
- Las lecturas públicas solo por **UUID** del display (`stations.uuid`). El id numérico deja de aceptarse en rutas públicas.
- Los payloads públicos no incluyen `organization_id`, ni ids internos, ni `pre_announce_ogg` o campos de administración.
- Opcional: token por display (cabecera o parte de la URL) para pantallas físicas, si el UUID se considera secreto insuficiente.
- Probar con dos organizaciones que la lectura pública de A por id de B devuelve 404.

## 2. Límite de peticiones y IP real detrás de Caddy + Nginx (Alta, configuración)

**Qué pasa.** El runbook pone Caddy delante de Nginx (frontend) y este delante del backend. El backend usa `TRUST_PROXY=1`, que solo confía en un salto. Con dos saltos, la IP que ve Express es la del contenedor de Nginx o la de la pasarela de Docker, no la del cliente. Todos los usuarios comparten un único contador:
- `/admin`: 300 peticiones por minuto para **todos** los administradores juntos.
- `/api` y lecturas públicas: 600 por minuto para **todas** las pantallas juntas.

Además, un atacante que agote ese contador deja sin panel y sin pantallas a todos.

**Recomendación.**
- En Nginx, recuperar la IP real con `set_real_ip_from <subred del proxy>; real_ip_header X-Forwarded-For;` (módulo `realip`, incluido en `nginx:alpine`) y reenviar `$remote_addr` ya corregida.
- Ajustar `TRUST_PROXY` al número real de saltos y corregir el runbook (§3 y tabla de problemas).
- Comprobación: desde dos IPs distintas, cada una debe tener su propio contador (cabeceras `RateLimit-*` diferentes).

## 3. Dependencias vulnerables (Alta)

`npm audit --omit=dev`:

| Paquete | Ámbito | Severidad | Corrección |
|---|---|---|---|
| `proxy-addr` 1.1.0–2.0.7 | backend | Crítica | Actualización disponible (vía Express) |
| `body-parser` < 1.20.9 | backend | Alta | Actualización disponible |
| `ws` 8.0.0–8.22.2 | backend | Alta | Actualización disponible |
| `ip-address` ≤ 10.7.3 | backend | Alta | Actualización disponible |
| `adm-zip` ≤ 0.6.0 | backend | Alta | Requiere salto de versión mayor (0.6.1) |
| `qs` 2.2.5–6.16.0 | backend | Moderada | Actualización disponible |
| `react-router` | frontend | Alta | Actualización disponible |
| `react-router-dom` | frontend | Moderada | Actualización disponible |

**Recomendación.** Actualizar dependencias, repetir `npm audit` y los tests. Revisar si `adm-zip` se usa en producción (importación de logos); si no es imprescindible, eliminarlo. Repetir el audit antes de cada despliegue.

## 4. Fuerza bruta contra contraseñas (Media)

Cada intento fallido ejecuta scrypt (unos 50 ms de CPU) y cuenta contra el límite general de `/admin` (300/min por IP). No hay bloqueo por usuario ni retardo. Con la IP real corregida (punto 2), un atacante puede probar unas 300 contraseñas por minuto por IP contra `admin`.

**Recomendación.**
- Límite específico para `/admin/auth/check` y para cualquier petición con credenciales inválidas: por ejemplo 10 fallos por 15 minutos por par IP–usuario, y un retardo creciente.
- No cachear los fallos (ya es así) y devolver el mismo mensaje para usuario inexistente y contraseña incorrecta (ya es así).

## 5. Promoción automática a administrador de plataforma (Media)

`ensureOrganizationData()` (arranque) convierte en administrador de plataforma al usuario activo más antiguo si no queda ninguno. Es una reparación útil tras edición manual de la base de datos, pero funciona también como escalada de privilegios: si se desactiva al último administrador por una vía no prevista, el siguiente arranque concede plataforma a otro usuario sin que nadie lo sepa.

**Recomendación.** Registrar un aviso en los logs de arranque y no promocionar automáticamente; que la reparación sea un comando explícito (`node src/scripts/...`).

## 6. Listado público de displays (Media)

`GET /admin/stations` sin sesión devuelve todos los displays con `organization_id`, `uuid`, `id` y `pre_announce_ogg`. Permite enumerar organizaciones y ids internos.

**Recomendación.** Sin sesión, devolver solo nombre, código, color y UUID del display; sin `organization_id` ni ids numéricos.

## 7. Servicios visibles entre organizaciones (Media)

Las rutas de servicios y paradas (`GET /admin/services`, `GET /admin/services/:id`, `GET /admin/services/:id/stops`) requieren sesión, pero no filtran por organización: cualquier usuario autenticado, de cualquier organización, ve los servicios de todas. Es coherente con tratar los servicios como catálogo compartido (decisión D9), pero contradice el aislamiento que sí se aplica a trenes y displays.

**Recomendación.** Decidir explícitamente: o los servicios pasan a tener organización (filtrar por la estación de sus paradas), o se documenta que son de lectura compartida y se restringen a plataforma.

## 8. Sin registro de auditoría (Media)

No hay registro de quién creó, cambió o borró usuarios, membresías u organizaciones. Para un despliegue con varias organizaciones, es necesario al menos para investigar incidentes.

**Recomendación.** Tabla `audit_log(fecha, usuario, organización, acción, objeto, detalle)` con escrituras en `/admin/users`, `/admin/organizations` y membresías, y el `req.id` como correlación en los logs.

## 9. Política de contraseñas (Baja)

Mínimo 8 caracteres, sin comprobación de contraseñas filtradas ni de usuario en la contraseña. Aceptable con límites de intentos (punto 4). Se puede subir el mínimo a 12 para administradores de plataforma.

## 10. WebSocket sin autenticación (Baja)

`/ws` acepta conexiones sin credenciales y envía `hello` y avisos de cambio sin datos de negocio (comprobado: solo `{"type":"hello"}` al conectar). El tope de clientes y el límite de tamaño ya existen. Riesgo bajo mientras los avisos no incluyan contenido.

**Recomendación.** Verificar que ningún aviso incluya datos de trenes o de organizaciones; si lo hace, filtrar por organización o enviar solo el tipo.

---

## Dependencias y entorno de despliegue

- **Caddy (TLS):** correcto según el runbook. Verificar HSTS si se quiere reforzar.
- **Secretos:** `.env` con `chmod 600`, fuera de git (ya está en `.gitignore`). `ADMIN_PASSWORD` se genera con `openssl rand`.
- **Copias de seguridad:** en el mismo host que la base de datos. Copia fuera de la VPS (ver runbook §6).
- **Firewall:** solo 22, 80 y 443. Recordar que Docker salta UFW: los puertos publicados deben ir en `127.0.0.1` (ya en el runbook).
- **Contenedores:** backend como `node`; imágenes basadas en `node:20-alpine` y `nginx:alpine`. Actualizar imágenes periódicamente.
- **Lo que no he revisado:** contenido de las imágenes Docker (qué ficheros entran en el contexto de build), SSH y sistema operativo de la VPS, y el service worker en producción.

## Orden recomendado antes de publicar

1. Punto 1 (lecturas públicas solo por UUID y sin `organization_id`) y comprobación con dos organizaciones.
2. Punto 2 (IP real detrás de los proxies) y comprobación con dos IPs.
3. Punto 3 (actualizar dependencias y repetir `npm audit`).
4. Puntos 4 y 5 (límite específico para credenciales y no promocionar automáticamente).
5. Resto de puntos según el uso previsto.
