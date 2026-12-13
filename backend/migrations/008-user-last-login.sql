-- Migración 008: último acceso de cada usuario.
ALTER TABLE users ADD COLUMN last_login_at TEXT;
