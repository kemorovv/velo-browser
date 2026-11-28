-- VELO Browser Schema v3 (1.2.0): per-site storage preferences and profile metadata.
-- Credential ciphertext layout remains unchanged; older vault rows are compatible.

CREATE TABLE IF NOT EXISTS site_preferences (
    origin TEXT PRIMARY KEY,
    allow_credentials INTEGER NOT NULL DEFAULT 1,
    allow_autofill INTEGER NOT NULL DEFAULT 0,
    cookies_mode TEXT NOT NULL DEFAULT 'default',
    last_seen TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS profile_metadata (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO profile_metadata (key, value) VALUES ('profile_name', 'Мой профиль');
