use crate::database::{Database, DbError};
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::process::Command;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadItem {
    pub id: String,
    pub url: String,
    pub filename: String,
    pub save_path: String,
    pub total_bytes: Option<i64>,
    pub received_bytes: i64,
    pub status: String, // "in_progress" | "completed" | "failed" | "cancelled"
    pub error_message: Option<String>,
    pub started_at: String,
    pub finished_at: Option<String>,
}

pub fn record_download_start(
    db: &Database,
    id: &str,
    url: &str,
    filename: &str,
    save_path: &str,
) -> Result<(), DbError> {
    db.with_conn(|conn| {
        conn.execute(
            "INSERT INTO downloads (id, url, filename, save_path, status, started_at)
             VALUES (?1, ?2, ?3, ?4, 'in_progress', datetime('now'));",
            rusqlite::params![id, url, filename, save_path],
        )?;
        Ok(())
    })
}

pub fn mark_download_finished(
    db: &Database,
    url: &str,
    save_path: &str,
    success: bool,
) -> Result<(), DbError> {
    let status = if success { "completed" } else { "failed" };
    let file_size = std::fs::metadata(save_path).ok().map(|m| m.len() as i64);
    db.with_conn(|conn| {
        conn.execute(
            "UPDATE downloads
             SET status = ?1,
                 save_path = ?2,
                 total_bytes = COALESCE(?3, total_bytes),
                 received_bytes = COALESCE(?3, received_bytes),
                 finished_at = datetime('now')
             WHERE id = (
                 SELECT id FROM downloads WHERE url = ?4 AND status = 'in_progress'
                 ORDER BY started_at DESC LIMIT 1
             );",
            rusqlite::params![status, save_path, file_size, url],
        )?;
        Ok(())
    })
}

pub fn list_downloads(db: &Database) -> Result<Vec<DownloadItem>, DbError> {
    db.with_conn(|conn| {
        let mut stmt = conn.prepare(
            "SELECT id, url, filename, save_path, total_bytes, received_bytes, status, error_message, started_at, finished_at
             FROM downloads ORDER BY started_at DESC LIMIT 200;",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(DownloadItem {
                id: row.get(0)?,
                url: row.get(1)?,
                filename: row.get(2)?,
                save_path: row.get(3)?,
                total_bytes: row.get(4)?,
                received_bytes: row.get(5)?,
                status: row.get(6)?,
                error_message: row.get(7)?,
                started_at: row.get(8)?,
                finished_at: row.get(9)?,
            })
        })?;
        Ok(rows.filter_map(Result::ok).collect())
    })
}

pub fn remove_download(db: &Database, id: &str) -> Result<(), DbError> {
    db.with_conn(|conn| {
        conn.execute("DELETE FROM downloads WHERE id = ?1;", [id])?;
        Ok(())
    })
}

pub fn cancel_download_record(db: &Database, id: &str) -> Result<(), DbError> {
    db.with_conn(|conn| {
        conn.execute(
            "UPDATE downloads SET status = 'cancelled', finished_at = datetime('now') WHERE id = ?1;",
            [id],
        )?;
        Ok(())
    })
}

pub fn clear_downloads(db: &Database) -> Result<(), DbError> {
    db.with_conn(|conn| {
        conn.execute("DELETE FROM downloads WHERE status != 'in_progress';", [])?;
        Ok(())
    })
}

pub fn open_downloaded_file(path: &str) -> Result<(), String> {
    if !Path::new(path).exists() {
        return Err("Файл не найден по указанному пути.".to_string());
    }
    #[cfg(target_os = "windows")]
    {
        Command::new("cmd")
            .args(["/C", "start", "", path])
            .spawn()
            .map_err(|e| format!("Не удалось открыть файл: {e}"))?;
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = path;
        Err("Открытие файлов поддерживается в сборке для Windows.".to_string())
    }
}

pub fn open_download_folder(path: &str) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        if Path::new(path).exists() {
            Command::new("explorer")
                .arg(format!("/select,{path}"))
                .spawn()
                .map_err(|e| format!("Не удалось открыть папку загрузок: {e}"))?;
        } else if let Some(parent) = Path::new(path).parent() {
            Command::new("explorer")
                .arg(parent)
                .spawn()
                .map_err(|e| format!("Не удалось открыть папку загрузок: {e}"))?;
        }
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = path;
        Err("Открытие папки поддерживается в сборке для Windows.".to_string())
    }
}
