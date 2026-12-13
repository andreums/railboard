# Runbook — Despliegue de RailBoard en una VPS propia

> **Idioma:** Español
> **Stack:** Docker Compose (backend Node 20 + frontend Nginx), SQLite en volumen Docker
> **Supuestos:** VPS con Ubuntu 22.04/24.04, acceso SSH con clave, un dominio apuntando a la IP de la VPS.

Este documento describe cómo llevar RailBoard de cero a producción en una VPS. Para incidentes y recuperación en marcha, ver [OPERATIONS.md](OPERATIONS.md).

---

## Arquitectura de despliegue

```
Internet :443 ──► Caddy (host, TLS automático)
                    │  reverse_proxy 127.0.0.1:8080
                    ▼
              frontend (Nginx en contenedor, :80 → 127.0.0.1:8080)
                    │  /api /admin /ws /uploads /health
                    ▼
              backend (Express, :4000, solo red interna de Docker)
                    │
                    ▼
              volúmenes: db-data (SQLite), uploads
```

- Solo se expone al exterior 80/443 (Caddy). El contenedor del frontend se publica **solo en loopback** (`127.0.0.1:8080`).
- El backend nunca se publica: solo usa `expose: 4000`.

> ⚠️ **Docker y UFW:** los puertos publicados por Docker saltan las reglas de UFW. Por eso el puerto del frontend se liga a `127.0.0.1` (ver paso 4) y no a `0.0.0.0`.

---

## 0. Requisitos previos

- [ ] VPS con al menos 1 vCPU, 1 GB RAM y 10 GB de disco.
- [ ] Dominio (p. ej. `railboard.midominio.es`) con registro **A** apuntando a la IP de la VPS.
- [ ] Acceso SSH con clave pública (no contraseña).
- [ ] Repositorio accesible desde la VPS (clonado por HTTPS con token de solo lectura, o por clave de despliegue SSH).

---

## 1. Preparar el servidor

Conectar como un usuario no root con `sudo`:

```bash
ssh usuario@IP_DE_LA_VPS
sudo apt update && sudo apt upgrade -y
sudo timedatectl set-timezone Europe/Madrid
```

Instalar Docker Engine y el plugin de Compose (desde el repositorio oficial de Docker):

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
# Cerrar sesión y volver a entrar para que el grupo surta efecto
docker version && docker compose version
```

Firewall: solo SSH, HTTP y HTTPS.

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status verbose
```

> No abrir 4000 ni 8080: el backend no se publica y el frontend solo escucha en loopback.

Opcional pero recomendado: endurecer SSH (`PasswordAuthentication no` en `/etc/ssh/sshd_config`) y `sudo apt install fail2ban`.

---

## 2. Obtener el código

```bash
sudo mkdir -p /opt/railboard && sudo chown $USER:$USER /opt/railboard
git clone https://github.com/<org>/railboard.git /opt/railboard
cd /opt/railboard
git log --oneline -1
```

Directorio de copias de seguridad (lo monta el compose en `./backups`):

```bash
mkdir -p /opt/railboard/backups
```

---

## 3. Configurar el entorno

```bash
cd /opt/railboard
cp .env.docker .env
chmod 600 .env
```

Generar una contraseña de administración fuerte y anotarla en el gestor de contraseñas:

```bash
openssl rand -base64 24
```

Editar `.env`:

```dotenv
# OBLIGATORIO. El backend no arranca en producción si vale "railboard" o está vacía.
ADMIN_PASSWORD=<la contraseña generada>

# URL pública exacta (con https://, sin barra final)
CORS_ORIGIN=https://railboard.midominio.es

# Vacío: el frontend usa rutas relativas y Nginx hace de proxy
VITE_API_URL=

# Solo loopback: el frontend no es accesible directamente desde Internet
HOST_PORT=127.0.0.1:8080

# Opcional (por defecto Europe/Madrid)
TZ=Europe/Madrid
```

> No copiar el `.env` del ordenador local a la VPS: contiene credenciales de desarrollo.

---

## 4. Primer arranque

```bash
cd /opt/railboard
docker compose config --quiet      # valida el compose y el .env (falla si falta ADMIN_PASSWORD)
docker compose up -d --build
docker compose ps                  # backend debe quedar "healthy"
```

Comprobaciones internas (sin salir a Internet):

```bash
curl -fsS http://127.0.0.1:8080/health          # → { "ok": true }
curl -sI http://127.0.0.1:8080/ | grep -iE "content-security-policy|x-frame-options"
docker compose logs --tail=50 backend
```

Si el backend se reinicia en bucle, el motivo casi siempre es `ADMIN_PASSWORD` vacía o con el valor de ejemplo: ver `docker compose logs backend`.

---

## 5. HTTPS con Caddy (en el host)

Caddy obtiene y renueva el certificado de Let's Encrypt automáticamente y gestiona WebSocket sin configuración extra.

```bash
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
```

`/etc/caddy/Caddyfile`:

```caddy
railboard.midominio.es {
    encode zstd gzip
    reverse_proxy 127.0.0.1:8080
}
```

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Verificación desde tu ordenador:

```bash
curl -fsS https://railboard.midominio.es/health
```

> Requisito: el DNS debe estar propagado y los puertos 80/443 abiertos; Let's Encrypt los necesita para validar el dominio.

---

## 6. Copia de seguridad automática

Según [OPERATIONS.md](OPERATIONS.md#copias-de-seguridad), un cron en el host. Crear `/etc/cron.hourly/railboard-backup`:

```bash
#!/bin/bash
docker exec railboard-backend sh -c "cp /app/data/data.db /app/data/backup-\$(date +\%Y\%m\%d-\%H\%M\%S).db"
docker exec railboard-backend sh -c "ls -t /app/data/backup-*.db | tail -n +31 | xargs rm -f"
```

```bash
sudo chmod +x /etc/cron.hourly/railboard-backup
```

> Las copias quedan dentro del volumen `db-data`. Para tener copias **fuera** de la VPS, descargarlas periódicamente (`scp`/`rsync`) o usar snapshots del proveedor.

---

## 6 bis. Usuarios del panel

El panel tiene cuentas propias (tabla `users`, contraseñas con scrypt):

- **Primer arranque:** si no hay usuarios, se crea `admin` con la contraseña de `ADMIN_PASSWORD`. Después, cambiar `ADMIN_PASSWORD` en `.env` **no** modifica ese usuario: la contraseña se cambia desde el panel (**Usuarios › Contraseña**).
- **Roles:** `Administrador` (todo, incluida la gestión de usuarios) y `Solo lectura` (ve el panel, el servidor rechaza cualquier escritura con 403).
- **Seguridad:** no se puede desactivar, eliminar ni degradar al último administrador activo, ni a uno mismo. Desactivar un usuario lo corta en la siguiente petición (la caché de credenciales dura como máximo 60 s).
- **Recomendación:** crear un administrador personal, comprobar que entra, y después dejar `admin` desactivado o con una contraseña guardada en el gestor de contraseñas.

## 6 ter. Recuperar el acceso de plataforma

Si no queda ningún administrador de plataforma activo, el arranque lo avisa en los logs. Recuperación explícita, dentro del contenedor:

```bash
docker compose exec backend node src/scripts/grant-platform-admin.js <usuario>
```

## 7. Migrar datos existentes (opcional)

Solo si se quiere llevar la base de datos del entorno local. **Nunca** se copia `data.db` con la aplicación en marcha: usar una copia consistente.

En el ordenador local:

```bash
sqlite3 backend/data.db ".backup /tmp/railboard-migracion.db"
scp /tmp/railboard-migracion.db usuario@IP_DE_LA_VPS:/opt/railboard/
```

En la VPS:

```bash
cd /opt/railboard
docker compose stop backend
docker compose cp railboard-migracion.db backend:/app/data/data.db
docker compose start backend
docker compose logs --tail=20 backend
rm railboard-migracion.db
```

> ⚠️ Esto sustituye la base de datos del volumen. Hacer antes una copia (paso 6 o `docker exec ... cp`).

---

## 8. Actualizar a una nueva versión

```bash
cd /opt/railboard
git fetch --all --tags
git log --oneline HEAD..origin/main        # revisar qué cambia
git pull --ff-only
docker compose up -d --build
docker compose ps
curl -fsS https://railboard.midominio.es/health
```

Los datos (`db-data`, `uploads`) persisten entre actualizaciones. **No usar** `docker compose down -v`.

Las migraciones SQL del backend se aplican al arrancar; revisar `docker compose logs backend` tras cada actualización.

---

## 9. Rollback

Si la nueva versión falla:

```bash
cd /opt/railboard
git log --oneline -5                       # identificar el commit anterior estable
git checkout <commit-estable>
docker compose up -d --build
```

Si además la migración ha alterado la base de datos, restaurar la copia previa (ver [OPERATIONS.md › Restaurar base de datos](OPERATIONS.md#restaurar-base-de-datos-desde-copia)) antes de volver a arrancar.

---

## 10. Verificación final (checklist)

- [ ] `https://railboard.midominio.es` carga la aplicación y el candado es válido.
- [ ] `https://railboard.midominio.es/health` responde `{ "ok": true }`.
- [ ] Pantallas físicas configuradas con la URL por UUID (`/display/<uuid>`), no por id numérico.
- [ ] Límite de peticiones por cliente: dos IPs distintas tienen contadores distintos (ver `docs/SECURITY-VPS.md`, punto 2).
- [ ] Panel de administración accesible en `/admin`: entrar como `admin` con la contraseña de `ADMIN_PASSWORD`.
- [ ] Crear los usuarios reales en **Usuarios** y cambiar la contraseña de `admin` (ver sección siguiente).
- [ ] Un panel en tiempo real conecta por WebSocket (la página no muestra «sin conexión»).
- [ ] `nmap -p 4000,8080 IP_DE_LA_VPS` desde fuera → puertos cerrados.
- [ ] `docker compose ps` → ambos servicios `running`, backend `healthy`.
- [ ] Copia de seguridad generada por el cron (`ls` de `/app/data/backup-*.db`).
- [ ] Reinicio de la VPS (`sudo reboot`) → la aplicación vuelve sola (`restart: unless-stopped`).

---

## Problemas frecuentes

| Síntoma | Causa probable | Solución |
|---|---|---|
| `ADMIN_PASSWORD no definido…` y el backend no arranca | `.env` sin contraseña o con `railboard` | Editar `.env` y `docker compose up -d` |
| `docker compose config` falla con «Define ADMIN_PASSWORD» | Falta la variable en `.env` | Añadirla |
| Caddy no emite certificado | DNS sin propagar o 80/443 cerrados | Revisar registro A, `ufw status`, `journalctl -u caddy` |
| Panel carga pero no guarda / 403 | `CORS_ORIGIN` no coincide con la URL pública | Corregir `.env` (con `https://`) y reiniciar backend |
| Trenes con hora desfasada | Zona horaria del contenedor | Verificar `TZ` en `.env` |
| Dirección IP del cliente siempre la misma | Nginx no toma la IP real de Caddy | Comprobar `set_real_ip_from` en `docker/nginx.conf`; `TRUST_PROXY=1` debe quedar en el compose |
| Puerto 8080 accesible desde Internet | `HOST_PORT` sin `127.0.0.1:` | Corregir `.env` y `docker compose up -d` |
