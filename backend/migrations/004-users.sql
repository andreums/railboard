-- Usuarios del panel de administración.
-- role: 'admin' (lectura y escritura + gestión de usuarios) | 'viewer' (solo lectura).
-- password_hash: scrypt (ver src/services/users.js). Nunca se guarda la contraseña en claro.
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('admin', 'viewer')),
  active        INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
