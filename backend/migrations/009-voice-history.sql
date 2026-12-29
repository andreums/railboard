-- Historial de anuncios generados desde Voice Studio (la megafonía automática de las
-- pantallas es anónima y no se registra).
CREATE TABLE IF NOT EXISTS voice_history (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  station_id      INTEGER,
  voice           TEXT NOT NULL,
  languages       TEXT NOT NULL,
  text            TEXT NOT NULL,
  audio_id        TEXT NOT NULL,
  created_by      TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_voice_history_org ON voice_history(organization_id, id);
