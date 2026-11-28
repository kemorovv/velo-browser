use chrono::Utc;
use rusqlite::{Connection, Result as SqlResult};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use thiserror::Error;

const MIGRATION_001: &str = include_str!("../../migrations/001_init.sql");
const MIGRATION_002: &str = include_str!("../../migrations/002_v1_1.sql");
const MIGRATION_003: &str = include_str!("../../migrations/003_v1_2.sql");

/// Ordered schema migrations. Each entry is `(version, sql)`; versions must be
/// unique and monotonically increasing. Adding a new migration is append-only —
/// never edit an already-released entry, or upgraded profiles will diverge from
/// fresh ones.
const MIGRATIONS: &[(i64, &str)] = &[
    (1, MIGRATION_001),
    (2, MIGRATION_002),
    (3, MIGRATION_003),
];

#[derive(Debug, Error)]
pub enum DbError {
    #[error("Ошибка SQLite: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("Ошибка ввода-вывода базы данных: {0}")]
    Io(#[from] std::io::Error),
    #[error("Не удалось получить блокировку базы данных")]
    LockPoisoned,
}

pub struct Database {
    pub path: PathBuf,
    conn: Mutex<Connection>,
}

impl Database {
    /// Initializes SQLite database with WAL mode, integrity verification,
    /// graceful corruption recovery, and versioned migrations.
    pub fn init(data_dir: &Path) -> Result<Self, DbError> {
        fs::create_dir_all(data_dir)?;
        let db_path = data_dir.join("velo.db");

        let conn = match Self::open_and_verify(&db_path) {
            Ok(c) => c,
            Err(err) => {
                log::error!("База данных повреждена или недоступна ({}). Выполняется резервное восстановление.", err);
                if db_path.exists() {
                    let backup_name = format!(
                        "velo.db.corrupt.{}",
                        Utc::now().format("%Y%m%d_%H%M%S")
                    );
                    let backup_path = data_dir.join(backup_name);
                    let _ = fs::rename(&db_path, &backup_path);
                }
                Self::open_and_verify(&db_path)?
            }
        };

        let db = Self {
            path: db_path,
            conn: Mutex::new(conn),
        };
        db.run_migrations()?;
        Ok(db)
    }

    fn open_and_verify(path: &Path) -> SqlResult<Connection> {
        let conn = Connection::open(path)?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.pragma_update(None, "foreign_keys", "ON")?;
        conn.pragma_update(None, "synchronous", "NORMAL")?;
        conn.pragma_update(None, "busy_timeout", 5000i64)?;

        let integrity: String = conn.query_row("PRAGMA quick_check;", [], |row| row.get(0))?;
        if integrity.to_lowercase() != "ok" {
            return Err(rusqlite::Error::SqliteFailure(
                rusqlite::ffi::Error::new(rusqlite::ffi::SQLITE_CORRUPT),
                Some(format!("PRAGMA quick_check failed: {integrity}")),
            ));
        }
        Ok(conn)
    }

    fn run_migrations(&self) -> Result<(), DbError> {
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;

        tx.execute_batch(
            "CREATE TABLE IF NOT EXISTS schema_migrations (
                version INTEGER PRIMARY KEY,
                applied_at TEXT NOT NULL DEFAULT (datetime('now'))
            );",
        )?;

        let current_version: i64 = tx
            .query_row(
                "SELECT COALESCE(MAX(version), 0) FROM schema_migrations;",
                [],
                |row| row.get(0),
            )
            .unwrap_or(0);

        for (version, sql) in MIGRATIONS {
            if *version <= current_version {
                continue;
            }
            tx.execute_batch(sql)?;
            tx.execute(
                "INSERT OR IGNORE INTO schema_migrations (version) VALUES (?1);",
                [version],
            )?;
            log::info!("Применена миграция схемы VELO №{version}.");
        }

        tx.commit()?;
        Ok(())
    }

    pub fn with_conn<F, T>(&self, f: F) -> Result<T, DbError>
    where
        F: FnOnce(&Connection) -> SqlResult<T>,
    {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        Ok(f(&conn)?)
    }

    pub fn with_tx<F, T>(&self, f: F) -> Result<T, DbError>
    where
        F: FnOnce(&rusqlite::Transaction<'_>) -> SqlResult<T>,
    {
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;
        let res = f(&tx)?;
        tx.commit()?;
        Ok(res)
    }
}
