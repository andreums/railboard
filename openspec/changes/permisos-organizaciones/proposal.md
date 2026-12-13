## Why

Hoy el panel tiene cuentas (`users`) con un rol global (`admin` o `viewer`). Eso no sirve cuando varias organizaciones (empresas o departamentos) comparten la aplicación: cada una debe ver y modificar solo sus trenes y sus displays, y tener sus propios roles y usuarios.

## What Changes

- Introducir **organizaciones** como ámbito de datos: cada una tiene miembros, roles, trenes y displays propios.
- Introducir **membresías**: un usuario pertenece a una o más organizaciones, con un rol por organización (`owner`, `admin`, `editor`, `viewer`).
- Separar el **administrador de plataforma** (gestiona organizaciones y el catálogo común) del rol dentro de cada organización.
- Acotar **trenes** y **displays** a su organización: un tren solo puede asignarse a un display de su misma organización.
- Permitir que cada organización **organice sus displays**: configuración, orden de trenes y estilo visual, sin afectar a otras organizaciones.
- **BREAKING**: el rol global `users.role` deja de controlar el acceso a datos. Se migra a membresías (ver `design.md`, plan de migración).

## Capabilities

### New Capabilities

- `organizations`: alta, edición y baja de organizaciones por el administrador de plataforma.
- `organization-memberships`: usuarios, roles por organización y permisos asociados.
- `organization-trains`: trenes con propietario (organización) y su asignación a displays.
- `organization-displays`: displays (estaciones) propios de una organización y su configuración.

### Modified Capabilities

Ninguna: `openspec/specs/` está vacío, por lo que todas las capacidades son nuevas.

## Out of Scope

- Catálogo común (operadores, tipos de tren, lugares, rutas, voces): sigue siendo global y solo lo edita el administrador de plataforma.
- Facturación, límites por plan y self-service de registro de organizaciones.
- Inicio de sesión con tokens o SSO: se mantiene la autenticación Basic actual.
- Restringir la visualización pública de los displays (`/api/stations/:id/board` y WebSocket): siguen siendo públicos.

## Impact

- Backend: `db.js`/migraciones (tablas `organizations`, `organization_members`, columnas `organization_id` en `trains` y `stations`), `routes.js` (middleware de permisos por organización), `services/users.js`.
- Frontend: selector de organización en el panel, pantallas de miembros y de displays por organización.
- Datos existentes: se crea una organización por defecto y se asignan todos los trenes y displays actuales a ella.
