-- Where each client is in the pipeline, plus a manual log of contact.

ALTER TABLE users ADD COLUMN pipeline_stage TEXT;

CREATE TABLE IF NOT EXISTS client_timeline (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('note', 'call', 'text', 'email', 'met_in_person')),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (client_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_client_timeline_client ON client_timeline (client_id, created_at DESC);
