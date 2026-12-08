-- Uslub Brain · D1 schema (idempotent: safe to run again)
-- One row per brain (one per person who connects Claude). Everything else is scoped by brain_id.

CREATE TABLE IF NOT EXISTS brains (
  id TEXT PRIMARY KEY,
  owner_ar TEXT, owner_en TEXT, title_ar TEXT, title_en TEXT,   -- seed values for a new brain
  key_hash TEXT NOT NULL UNIQUE,                                -- sha256 of the secret connector key
  key_enc TEXT,                                                 -- the key, AES-GCM sealed with BRAIN_SECRET (to show it in the dashboard)
  pass_hash TEXT,                                               -- dashboard password (PBKDF2); NULL until first set-up
  seeded INTEGER NOT NULL DEFAULT 0,
  attendance_access TEXT NOT NULL DEFAULT 'off',               -- off / read / full: the attendance tools in Claude
  created_at TEXT NOT NULL, last_seen_at TEXT
);

-- memories, notes, highlights, preferences, tasks, projects, session summaries
CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  brain_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT,
  body TEXT,
  tags TEXT NOT NULL DEFAULT '',          -- ",tag1,tag2,"
  pinned INTEGER NOT NULL DEFAULT 0,
  status TEXT,                            -- tasks: open / done · projects: active / on_hold / done
  due_at TEXT,                            -- tasks and reminders: YYYY-MM-DD or ISO time
  meta TEXT,                              -- JSON (project client, location, …)
  source TEXT,                            -- chat / dashboard / seed
  search TEXT NOT NULL DEFAULT '',        -- normalised text for search (Arabic-aware)
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS items_brain ON items (brain_id, deleted_at, kind, pinned, updated_at);

CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY,
  brain_id TEXT NOT NULL,
  name TEXT NOT NULL, name_alt TEXT, company TEXT, role TEXT, relation TEXT,
  phones TEXT, emails TEXT, notes TEXT,
  tags TEXT NOT NULL DEFAULT '',
  pinned INTEGER NOT NULL DEFAULT 0,
  search TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS contacts_brain ON contacts (brain_id, deleted_at, pinned, updated_at);

CREATE TABLE IF NOT EXISTS signatures (
  id TEXT PRIMARY KEY,
  brain_id TEXT NOT NULL,
  label TEXT, lang TEXT NOT NULL, channel TEXT NOT NULL, body TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 1,
  search TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS signatures_brain ON signatures (brain_id, deleted_at, lang, channel);

-- profile: free key/value (name_ar, title_en, phones, emails, websites, social, addresses, company.*)
CREATE TABLE IF NOT EXISTS profile (
  brain_id TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, updated_at TEXT NOT NULL,
  PRIMARY KEY (brain_id, key)
);

-- every change, with the previous version (edit history + recent activity)
CREATE TABLE IF NOT EXISTS history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brain_id TEXT NOT NULL, ref_id TEXT, ref_type TEXT, action TEXT NOT NULL, via TEXT, summary TEXT, before TEXT, at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS history_brain ON history (brain_id, at);
CREATE INDEX IF NOT EXISTS history_ref ON history (ref_id);

-- dashboard sign-in sessions
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, brain_id TEXT NOT NULL, expires_at TEXT NOT NULL, created_at TEXT NOT NULL
);

-- OAuth 2.1 (fallback sign-in for Claude clients that ask for it)
CREATE TABLE IF NOT EXISTS oauth_clients (
  client_id TEXT PRIMARY KEY, name TEXT, redirect_uris TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS oauth_codes (
  code_hash TEXT PRIMARY KEY, client_id TEXT NOT NULL, brain_id TEXT NOT NULL, redirect_uri TEXT NOT NULL,
  challenge TEXT NOT NULL, scope TEXT, expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS oauth_tokens (
  token_hash TEXT PRIMARY KEY, kind TEXT NOT NULL, client_id TEXT NOT NULL, brain_id TEXT NOT NULL,
  scope TEXT, expires_at TEXT NOT NULL, created_at TEXT NOT NULL
);

-- failed sign-in attempts (rate limit)
CREATE TABLE IF NOT EXISTS attempts (k TEXT NOT NULL, at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS attempts_k ON attempts (k, at);

-- Excel files created by the tools (download link /f/<token>, valid 7 days)
CREATE TABLE IF NOT EXISTS files (
  id_hash TEXT PRIMARY KEY, brain_id TEXT NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER,
  data TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS files_exp ON files (expires_at);
