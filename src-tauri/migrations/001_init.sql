-- VELO Browser SQLite Schema v1
-- No website passwords, no telemetry, no remote sync.

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bookmark_folders (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    parent_id TEXT NULL REFERENCES bookmark_folders(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bookmarks (
    id TEXT PRIMARY KEY,
    folder_id TEXT NOT NULL REFERENCES bookmark_folders(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    favicon TEXT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_bookmarks_folder ON bookmarks(folder_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_bookmarks_url ON bookmarks(url);

CREATE TABLE IF NOT EXISTS history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    url TEXT NOT NULL,
    title TEXT NOT NULL,
    favicon TEXT NULL,
    visit_count INTEGER NOT NULL DEFAULT 1,
    visited_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_history_visited_at ON history(visited_at DESC);
CREATE INDEX IF NOT EXISTS idx_history_url ON history(url);
CREATE INDEX IF NOT EXISTS idx_history_title ON history(title);

CREATE TABLE IF NOT EXISTS recently_closed_tabs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    url TEXT NOT NULL,
    title TEXT NOT NULL,
    favicon TEXT NULL,
    closed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_recently_closed_at ON recently_closed_tabs(closed_at DESC);

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS quick_access (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    favicon TEXT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_quick_access_order ON quick_access(sort_order);

CREATE TABLE IF NOT EXISTS downloads (
    id TEXT PRIMARY KEY,
    url TEXT NOT NULL,
    filename TEXT NOT NULL,
    save_path TEXT NOT NULL,
    total_bytes INTEGER NULL,
    received_bytes INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'in_progress',
    error_message TEXT NULL,
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    finished_at TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_downloads_started ON downloads(started_at DESC);

-- Seed default root bookmark folders
INSERT OR IGNORE INTO bookmark_folders (id, name, parent_id, sort_order) VALUES
    ('bar', 'Панель закладок', NULL, 0),
    ('other', 'Другие закладки', NULL, 1);

-- Seed default offline-friendly quick access shortcuts
INSERT OR IGNORE INTO quick_access (id, title, url, sort_order) VALUES
    ('qa-google', 'Google', 'https://www.google.com', 0),
    ('qa-wiki', 'Википедия', 'https://ru.wikipedia.org', 1),
    ('qa-github', 'GitHub', 'https://github.com', 2),
    ('qa-duckduckgo', 'DuckDuckGo', 'https://duckduckgo.com', 3);
