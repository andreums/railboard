## Context

- Un **display** es una estación con su configuración (`stations` + `station_display_configs`). Los trenes referencian una estación con `trains.station_id` (ON DELETE SET NULL).
- Las cuentas están en `users` (migración 004) con `role` global `admin` | `viewer`, y la autenticación es Basic contra la base de datos.
- Ver `proposal.md` para el motivo y el alcance.

## Goals / Non-Goals

**Goals:**
- Aislar datos de trenes y displays por organización en todas las rutas de escritura y lectura del panel.
- Roles por organización con una matriz de permisos única y comprobable.
- Migración sin pérdida de datos para la instalación actual.

**Non-Goals:**
- Permisos a nivel de campo o de registro individual dentro de una organización.
- Organizaciones anidadas o jerarquías entre organizaciones.

## Decisions

**D1. Propiedad por columna, no por tabla separada.** `trains.organization_id` y `stations.organization_id` (NOT NULL tras la migración). Alternativa descartada: tablas de pertenencia N:M para trenes, porque un tren pertenece a una sola organización y complicaría las consultas del tablero.

**D2. Catálogo común global.** `operators`, `train_types`, `places`, `services` y rutas no tienen `organization_id`. Alternativa: catálogo por organización. Se descarta por duplicación y por el coste de mantener logotipos y voces; queda como posible evolución (ver Open Questions).

**D3. Roles por organización en `organization_members(organization_id, user_id, role)`.** Matriz de permisos:

| Acción | owner | admin | editor | viewer |
|---|:-:|:-:|:-:|:-:|
| Ver trenes y displays de la organización | ✔ | ✔ | ✔ | ✔ |
| Crear/editar/borrar trenes | ✔ | ✔ | ✔ | — |
| Configurar displays y asignar trenes | ✔ | ✔ | ✔ | — |
| Crear/borrar displays | ✔ | ✔ | — | — |
| Gestionar miembros (invitar, cambiar rol) | ✔ | ✔ (no owners) | — | — |
| Renombrar/borrar la organización | ✔ | — | — | — |

**D4. Administrador de plataforma.** `users.is_platform_admin` (0/1). Puede crear organizaciones, ver todas y editar el catálogo común. No tiene por sí mismo permisos sobre los datos de una organización salvo que sea miembro.

**D5. Ámbito activo.** Cada petición de panel indica la organización activa con cabecera `X-Organization-Id`. El servidor verifica la membresía antes de cualquier otra comprobación. Alternativa: segmento de ruta `/admin/orgs/:id/...`; se descarta para no duplicar 60 rutas, aunque la cabecera exige que el servidor rechace peticiones sin ella en rutas de datos.

**D6. Restricción cruzada.** Asignar un tren a un display exige que ambos pertenezcan a la misma organización; si no, 422.

**D7. Lectura pública sin cambios.** Los endpoints públicos de tablero y el WebSocket no requieren membresía. Así los displays físicos siguen funcionando sin credenciales.

## Risks / Trade-offs

- **Fuga de datos entre organizaciones** → cada consulta de datos filtra por `organization_id` obtenido de la membresía verificada, nunca del cuerpo de la petición; tests de aislamiento por organización en cada ruta.
- **Olvidar una ruta sin filtro** → inventario de rutas de `routes.js` marcado por cada tarea; test que recorre todas las rutas admin con dos organizaciones.
- **Caché de credenciales de 60 s** (`services/users.js`) → al quitar una membresía se invalida la caché; el cambio de rol surte efecto en la siguiente petición tras invalidar.
- **Basic auth en cada petición** → aceptable para el tamaño actual; tokens de sesión quedan fuera de alcance.

## Migration Plan

Implementado tal como se describe (ver también «Desviaciones» abajo):

1. Columnas `organization_id` en `trains` y `stations`, y `stations.uuid`: `ALTER` idempotentes en `db.js`, sin `REFERENCES` (el patrón que ya usan las demás columnas).
2. Migración `005-organizations.sql` (dentro de `BEGIN`/`COMMIT`): tablas `organizations` y `organization_members`, columna `users.is_platform_admin`, organización «Por defecto» y asignación de datos existentes. Antiguo `admin` → plataforma + owner; antiguo `viewer` → viewer.
3. En cada arranque, `ensureOrganizationData()` asigna a la organización por defecto los trenes y displays sin propietario (seeds y herramientas) y garantiza al menos un administrador de plataforma activo.
4. Primer arranque sin usuarios: `ensureBootstrapAdmin()` crea `admin` como plataforma + owner de la organización por defecto.
5. Verificado sobre una copia de `backend/data.db`: 145 trenes asignados, todas las estaciones con UUID, admin como owner.
6. Rollback: restaurar la copia previa de `data.db` (ver `docs/OPERATIONS.md`). Las columnas son aditivas y una versión anterior las ignora.

## Desviaciones respecto al plan inicial

- **D8. Identificador público de display (UUID v4).** `stations.uuid` con índice único. Las rutas de displays aceptan UUID o id numérico (`stationIdFromRef`); el id numérico se mantiene por compatibilidad con displays ya desplegados.
- **D9. Servicios y paradas.** Los servicios y sus altas/ediciones son catálogo de plataforma. Las acciones sobre paradas (llegada, salida, paso, retraso) las hace un editor, solo si la estación de la parada pertenece a su organización.
- **D5 implementado** con `X-Organization-Id` verificado en cada petición; la caché de credenciales solo guarda la verificación de la contraseña, y membresías y rol de plataforma se leen en cada petición.
- **Renombrar y borrar organizaciones** es solo de plataforma (así lo fija el spec `organizations`); el owner gestiona miembros.

## Open Questions

- ¿Las organizaciones podrán añadir operadores y tipos de tren propios? Afecta a `organization-trains`, pero puede llegar en un cambio posterior sin romper este.
