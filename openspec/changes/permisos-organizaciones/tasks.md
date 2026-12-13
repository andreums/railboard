# Tasks

## 1. Datos y migración

- [x] 1.1 Migración `005-organizations.sql`: tablas `organizations` y `organization_members` con restricción UNIQUE(organization_id, user_id) y CHECK de roles.
- [x] 1.2 Añadir `users.is_platform_admin` y `organization_id` (con FK) a `trains` y `stations`.
- [x] 1.3 Script de migración de datos: organización «Por defecto», asignación de trenes y displays existentes, mapeo de usuarios `admin`/`viewer` (ver design.md, Migration Plan).
- [x] 1.4 Test de migración sobre una base con datos reales copiada (sin trenes ni displays huérfanos).

## 2. Organizaciones y membresías (backend)

- [x] 2.1 Servicio `services/organizations.js`: CRUD con validación de nombre único (sin distinguir mayúsculas).
- [x] 2.2 Middleware `requireOrganization(minRole)`: lee `X-Organization-Id`, verifica membresía y rol antes de la lógica de la ruta.
- [x] 2.3 Rutas `/admin/organizations` (solo plataforma) y `/admin/organizations/:id/members` (owner/admin según matriz).
- [x] 2.4 Invalidar la caché de credenciales al cambiar membresías o roles.
- [x] 2.5 Tests: matriz de permisos completa, último owner protegido, membresía revocada.

## 3. Trenes y displays (backend)

- [x] 3.1 Filtrar todas las consultas de trenes y displays por `organization_id` obtenido de la membresía.
- [x] 3.2 Validar asignación tren→display dentro de la misma organización (422).
- [x] 3.3 Restringir creación y borrado de displays a admin/owner; configuración a editor.
- [x] 3.4 Test de inventario: recorrer todas las rutas de `routes.js` con datos de dos organizaciones y comprobar que ninguna filtra datos cruzados.
- [x] 3.5 Mantener el tablero público y el WebSocket sin credenciales; test de regresión.

## 4. Panel (frontend)

- [x] 4.1 Selector de organización activa en la cabecera del panel; enviar `X-Organization-Id` en `api.ts`.
- [x] 4.2 Sección «Organizaciones» solo para administradores de plataforma.
- [x] 4.3 Sección «Miembros» con cambio de rol y eliminación, respetando la matriz.
- [x] 4.4 Ocultar controles de escritura para viewers: aviso de solo lectura y contenido `inert` en `AdminShell`.

## 5. Verificación y despliegue

- [x] 5.1 `openspec validate permisos-organizaciones --strict` sin errores.
- [ ] 5.2 Pruebas manuales con dos organizaciones y tres roles en navegador.
- [x] 5.3 Copia de seguridad previa al despliegue y procedimiento de rollback documentados en `docs/RUNBOOK-VPS.md`.
- [x] 5.4 Actualizar `docs/OPERATIONS.md` y `docs/DOMAIN-MODEL.md` con el nuevo modelo.

## 6. Añadido durante la implementación

- [x] 6.1 Identificador UUID v4 para displays (`stations.uuid`), aceptado en rutas junto al id numérico.
- [x] 6.2 Tests de aislamiento entre organizaciones, UUID e inventario de rutas (`organizations.integration.test.js`).
