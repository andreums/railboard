-- Migración 006: registro de auditoría de acciones administrativas.
-- Guarda quién hizo qué sobre usuarios, organizaciones y membresías.
CREATE TABLE IF NOT EXISTS audit_log (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  actor_id        INTEGER,
  actor           TEXT,
  organization_id INTEGER,
  action          TEXT NOT NULL,
  target          TEXT,
  detail          TEXT
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at);
