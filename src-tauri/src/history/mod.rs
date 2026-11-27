use crate::database::{Database, DbError};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryEntry {
    pub id: i64,
    pub url: String,
    pub title: String,
    pub favicon: Option<String>,
    pub visit_count: i64,
    pub visited_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickAccessItem {
    pub id: String,
    pub title: String,
    pub url: String,
    pub favicon: Option<String>,
    pub sort_order: i64,
}

pub fn record_visit(
    db: &Database,
    url: &str,
    title: &str,
    favicon: Option<&str>,
    is_private: bool,
) -> Result<(), DbError> {
    if is_private || url.starts_with("velo://") || url == "about:blank" {
        return Ok(());
    }
    let clean_title = if title.trim().is_empty() { url } else { title };
    db.with_conn(|conn| {
        conn.execute(
            "INSERT INTO history (url, title, favicon, visit_count, visited_at)
             VALUES (?1, ?2, ?3, 1, datetime('now'));",
            rusqlite::params![url, clean_title, favicon],
        )?;
        Ok(())
    })
}

pub fn list_history(db: &Database, query: Option<&str>, limit: i64) -> Result<Vec<HistoryEntry>, DbError> {
    db.with_conn(|conn| {
        let mut results = Vec::new();
        if let Some(q) = query.filter(|s| !s.trim().is_empty()) {
            let pattern = format!("%{}%", q.trim());
            let mut stmt = conn.prepare(
                "SELECT id, url, title, favicon, visit_count, visited_at
                 FROM history
                 WHERE title LIKE ?1 OR url LIKE ?1
                 ORDER BY visited_at DESC LIMIT ?2;",
            )?;
            let rows = stmt.query_map(rusqlite::params![pattern, limit], |row| {
                Ok(HistoryEntry {
                    id: row.get(0)?,
                    url: row.get(1)?,
                    title: row.get(2)?,
                    favicon: row.get(3)?,
                    visit_count: row.get(4)?,
                    visited_at: row.get(5)?,
                })
            })?;
            for r in rows.flatten() {
                results.push(r);
            }
        } else {
            let mut stmt = conn.prepare(
                "SELECT id, url, title, favicon, visit_count, visited_at
                 FROM history
                 ORDER BY visited_at DESC LIMIT ?1;",
            )?;
            let rows = stmt.query_map([limit], |row| {
                Ok(HistoryEntry {
                    id: row.get(0)?,
                    url: row.get(1)?,
                    title: row.get(2)?,
                    favicon: row.get(3)?,
                    visit_count: row.get(4)?,
                    visited_at: row.get(5)?,
                })
            })?;
            for r in rows.flatten() {
                results.push(r);
            }
        }
        Ok(results)
    })
}

pub fn list_frequently_visited(db: &Database, limit: i64) -> Result<Vec<HistoryEntry>, DbError> {
    db.with_conn(|conn| {
        let mut stmt = conn.prepare(
            "SELECT MAX(id), url, MAX(title), MAX(favicon), COUNT(*) as visits, MAX(visited_at)
             FROM history
             GROUP BY url
             ORDER BY visits DESC, MAX(visited_at) DESC
             LIMIT ?1;",
        )?;
        let rows = stmt.query_map([limit], |row| {
            Ok(HistoryEntry {
                id: row.get(0)?,
                url: row.get(1)?,
                title: row.get(2)?,
                favicon: row.get(3)?,
                visit_count: row.get(4)?,
                visited_at: row.get(5)?,
            })
        })?;
        Ok(rows.filter_map(Result::ok).collect())
    })
}

pub fn delete_entry(db: &Database, id: i64) -> Result<(), DbError> {
    db.with_conn(|conn| {
        conn.execute("DELETE FROM history WHERE id = ?1;", [id])?;
        Ok(())
    })
}

/// Clears history by period: "hour" | "day" | "week" | "month" | "all".
pub fn clear_by_period(db: &Database, period: &str) -> Result<usize, DbError> {
    db.with_conn(|conn| {
        let deleted = match period {
            "hour" => conn.execute(
                "DELETE FROM history WHERE visited_at >= datetime('now', '-1 hour');",
                [],
            )?,
            "day" => conn.execute(
                "DELETE FROM history WHERE visited_at >= datetime('now', '-1 day');",
                [],
            )?,
            "week" => conn.execute(
                "DELETE FROM history WHERE visited_at >= datetime('now', '-7 days');",
                [],
            )?,
            "month" => conn.execute(
                "DELETE FROM history WHERE visited_at >= datetime('now', '-30 days');",
                [],
            )?,
            _ => conn.execute("DELETE FROM history;", [])?,
        };
        Ok(deleted)
    })
}

pub fn list_quick_access(db: &Database) -> Result<Vec<QuickAccessItem>, DbError> {
    db.with_conn(|conn| {
        let mut stmt = conn.prepare(
            "SELECT id, title, url, favicon, sort_order FROM quick_access ORDER BY sort_order ASC;",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(QuickAccessItem {
                id: row.get(0)?,
                title: row.get(1)?,
                url: row.get(2)?,
                favicon: row.get(3)?,
                sort_order: row.get(4)?,
            })
        })?;
        Ok(rows.filter_map(Result::ok).collect())
    })
}

pub fn upsert_quick_access(
    db: &Database,
    id: Option<&str>,
    title: &str,
    url: &str,
) -> Result<QuickAccessItem, DbError> {
    let item_id = id
        .map(ToString::to_string)
        .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());

    db.with_conn(|conn| {
        let next_order: i64 = conn
            .query_row("SELECT COALESCE(MAX(sort_order), -1) + 1 FROM quick_access;", [], |r| r.get(0))
            .unwrap_or(0);
        conn.execute(
            "INSERT INTO quick_access (id, title, url, sort_order) VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(id) DO UPDATE SET title = excluded.title, url = excluded.url;",
            rusqlite::params![item_id, title, url, next_order],
        )?;
        conn.query_row(
            "SELECT id, title, url, favicon, sort_order FROM quick_access WHERE id = ?1;",
            [&item_id],
            |row| {
                Ok(QuickAccessItem {
                    id: row.get(0)?,
                    title: row.get(1)?,
                    url: row.get(2)?,
                    favicon: row.get(3)?,
                    sort_order: row.get(4)?,
                })
            },
        )
    })
}

pub fn delete_quick_access(db: &Database, id: &str) -> Result<(), DbError> {
    db.with_conn(|conn| {
        conn.execute("DELETE FROM quick_access WHERE id = ?1;", [id])?;
        Ok(())
    })
}

pub fn reorder_quick_access(db: &Database, ordered_ids: &[String]) -> Result<(), DbError> {
    db.with_tx(|tx| {
        for (idx, id) in ordered_ids.iter().enumerate() {
            tx.execute(
                "UPDATE quick_access SET sort_order = ?1 WHERE id = ?2;",
                rusqlite::params![idx as i64, id],
            )?;
        }
        Ok(())
    })
}
