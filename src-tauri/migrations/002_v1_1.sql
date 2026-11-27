-- VELO Browser SQLite Schema v2 (1.1.0)
-- Adds the local password vault, favicon cache, form drafts and omnibox indexes.
--
-- Security model: stored passwords are encrypted with AES-256-GCM using a key
-- derived from the user's master password via Argon2id. Plaintext passwords are
-- never written to this file. The master key lives only in process memory.
-- NOTE: no explicit BEGIN/COMMIT here — the migrator runs each file inside its
-- own transaction, and a nested BEGIN would fail.

-- Single-row table holding KDF parameters, salt and unlock verifier.
CREATE TABLE IF NOT EXISTS credential_vault (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    kdf_salt BLOB NOT NULL,
    kdf_m_cost INTEGER NOT NULL,
    kdf_t_cost INTEGER NOT NULL,
    kdf_p_cost INTEGER NOT NULL,
    verifier BLOB NOT NULL,
    verifier_nonce BLOB NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Encrypted website credentials. `origin` is a normalised scheme://host[:port].
CREATE TABLE IF NOT EXISTS credentials (
    id TEXT PRIMARY KEY,
    origin TEXT NOT NULL,
    username TEXT NOT NULL,
    password_ct BLOB NOT NULL,
    password_nonce BLOB NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_used_at TEXT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_credentials_origin_user
    ON credentials(origin, username);
CREATE INDEX IF NOT EXISTS idx_credentials_origin ON credentials(origin);

-- Favicon cache: tiny data-URL payloads keyed by host, so tab icons and
-- autocomplete entries render instantly without hitting the network.
CREATE TABLE IF NOT EXISTS favicons (
    host TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    fetched_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Local (never synced) drafts of partially filled forms per site.
CREATE TABLE IF NOT EXISTS form_drafts (
    origin TEXT PRIMARY KEY,
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Omnibox ranking support.
CREATE INDEX IF NOT EXISTS idx_history_title_lower ON history(title COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_bookmarks_title_lower ON bookmarks(title COLLATE NOCASE);
