-- Migración 005: organizaciones, membresías y rol de plataforma.
-- Las columnas organization_id de trains y stations se añaden en db.js (ALTER
-- idempotente, como el resto de columnas). Aquí: tablas, rol de plataforma y
-- datos existentes asignados a la organización por defecto.
-- Nota: runMigrations ejecuta el archivo completo; la transacción va explícita.

BEGIN;

CREATE TABLE IF NOT EXISTS organizations (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL UNIQUE COLLATE NOCASE,
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS organization_members (
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role            TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'editor', 'viewer')),
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (organization_id, user_id)
);

ALTER TABLE users ADD COLUMN is_platform_admin INTEGER NOT NULL DEFAULT 0 CHECK (is_platform_admin IN (0, 1));

INSERT INTO organizations (name, is_default) VALUES ('Por defecto', 1);

UPDATE trains   SET organization_id = (SELECT id FROM organizations WHERE is_default = 1) WHERE organization_id IS NULL;
UPDATE stations SET organization_id = (SELECT id FROM organizations WHERE is_default = 1) WHERE organization_id IS NULL;

-- Antiguo rol global «admin» → administrador de plataforma y owner de la organización por defecto.
-- Antiguo «viewer» → viewer de la organización por defecto.
UPDATE users SET is_platform_admin = 1 WHERE role = 'admin';
INSERT INTO organization_members (organization_id, user_id, role)
  SELECT (SELECT id FROM organizations WHERE is_default = 1), id,
         CASE WHEN role = 'admin' THEN 'owner' ELSE 'viewer' END
  FROM users;

CREATE INDEX IF NOT EXISTS idx_trains_organization   ON trains(organization_id);
CREATE INDEX IF NOT EXISTS idx_stations_organization ON stations(organization_id);
CREATE INDEX IF NOT EXISTS idx_members_user          ON organization_members(user_id);

COMMIT;
