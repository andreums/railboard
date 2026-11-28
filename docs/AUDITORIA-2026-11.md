# Auditoría de seguridad y usabilidad — noviembre 2026

Rama: `fix/auditoria-seguridad-usabilidad`. Revisión completa del backend, frontend e
infraestructura, con todos los arreglos aplicados y verificados (tests, build, imágenes
Docker, `nginx -t` y pruebas en navegador).

## Seguridad

| Gravedad | Hallazgo | Estado |
|---|---|---|
| Crítica | La contraseña del admin iba en el bundle público (`btoa("admin:railboard")` en `api.ts` y `routeApi.ts`) | **Arreglado**: formulario de acceso (`AdminAuthGate`), sesión en `sessionStorage`, nueva ruta `GET /admin/auth/check` |
| Crítica | Contraseña por defecto en producción (`.env.docker` versionado, `docker-compose` con `railboard`) | **Arreglado**: el backend no arranca en producción sin `ADMIN_PASSWORD` propio; compose lo exige; `.env.docker` es plantilla vacía |
| Alta | `POST /api/admin/routes/reload` sin autenticación ni límite (DoS) | **Arreglado**: eliminada (queda la versión protegida en `/admin`) y límite de peticiones en `/api` |
| Alta | Límite de peticiones compartido por todos los clientes detrás de nginx | **Arreglado**: `TRUST_PROXY` (compose lo fija a `1`) |
| Media | WebSocket sin límite de tamaño ni de conexiones | **Arreglado**: `maxPayload` 1 KiB, cierre si el cliente envía, tope `WS_MAX_CLIENTS` |
| Media | Cabeceras de seguridad de nginx perdidas en casi todas las rutas; sin CSP | **Arreglado**: cabeceras heredadas en todo el sitio + CSP |
| Media | multer 1.x con fallos de DoS conocidos | **Arreglado**: multer 2.x |
| Media | Solo HTTP (credenciales en claro) | **Pendiente (infraestructura)**: terminar TLS delante de nginx (Caddy, Traefik o certificados en nginx) |
| Baja | SVG admitido en subidas; extensión no comprobada contra el contenido | **Arreglado** |
| Baja | URLs de logos/iconos sin validar | **Arreglado**: solo `/uploads/…` o `http(s)://` |
| Baja | CSRF con credenciales Basic cacheadas | **Arreglado**: las escrituras en `/admin` exigen `X-Requested-With` |
| Baja | Contenedores como root; BD y `.git` dentro del contexto de build; binding de macOS rompía `npm ci` en Linux | **Arreglado** |
| Baja | Logs, pids y BD vacía versionados | **Arreglado** (fuera de git; `.gitignore` ampliado) |
| Baja | `/trains/reorder` y parches de configuración sin validar | **Arreglado** |
| Baja | El service worker cacheaba respuestas autenticadas de `/admin` | **Arreglado** |
| Baja | `error.message` devuelto en dos validadores de servicios | Sin cambios: los mensajes son de validación y útiles en el panel |

Extra encontrado al revisar nginx: la `location` de estáticos capturaba `/uploads/*.png`
y daba 404 en Docker. Arreglado con `location ^~ /uploads/`.

## Usabilidad

- Diálogos propios accesibles (`components/admin/dialogs.tsx`) en lugar de
  `confirm`/`prompt`/`alert` (19 casos); confirmación en todas las acciones
  destructivas, incluidas las que no la tenían ("Panel completo", "Cargar trenes
  ficticios", borrar destinos, quitar audio de preaviso).
- Las acciones sobre trenes y la generación automática ya no recargan toda la
  configuración (no se pierden cambios sin guardar).
- Errores visibles y botones bloqueados mientras trabajan (sin doble envío);
  validación de campos obligatorios; la generación automática se detiene y avisa
  si falla.
- Pantalla de error con "Reintentar" si la carga inicial del panel falla.
- Modales con `role="dialog"`, título asociado y cierre con Escape; avisos
  (toast) por encima de los modales y anunciados a lectores de pantalla.
- `DisplayConfig`: errores y confirmaciones visibles, recarga sin pantalla
  completa, el modal no se cierra con un clic fuera.
- Servicios y generación de trenes con el sistema de diseño del panel.
- Pantalla pública: ante un fallo de red mantiene los últimos datos con un aviso
  "Sin conexión · datos de HH:MM"; el respaldo solo usa trenes de su estación; una
  estación sin trenes muestra "No hay trenes programados" en lugar de cargar para
  siempre; sin imágenes enlazadas de terceros; animación de carga con
  `prefers-reduced-motion`.
- Enlaces rotos "Abrir Control" (`/control/:id` no existe) sustituidos por
  "Configurar".

## Pendiente

- TLS en el despliegue (ver arriba).
- Asociar con `htmlFor`/`id` las ~60 etiquetas del panel que son hermanas de su
  campo (los campos sin etiqueta visible ya tienen `aria-label`).
- Aviso al salir con cambios sin guardar (`beforeunload`).

## Cambios que afectan al despliegue

- **Obligatorio** definir `ADMIN_PASSWORD` en `.env` (producción).
- El panel pide la contraseña al entrar en `/admin`.
- Volúmenes Docker creados con imágenes anteriores (propiedad de root): ejecutar una
  vez `chown -R 1000:1000` sobre `db-data` y `uploads`, porque el backend ya no se
  ejecuta como root.
