use crate::database::{Database, DbError};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TabInfo {
    pub id: String,
    pub webview_label: String,
    pub title: String,
    pub url: String,
    pub favicon: Option<String>,
    pub is_loading: bool,
    pub is_private: bool,
    pub is_internal: bool,
    pub can_go_back: bool,
    pub can_go_forward: bool,
    pub zoom_factor: f64,
    pub error_message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClosedTabRecord {
    pub id: i64,
    pub url: String,
    pub title: String,
    pub favicon: Option<String>,
    pub closed_at: String,
}

#[derive(Debug, Default)]
pub struct TabManager {
    pub tabs: Vec<TabInfo>,
    pub active_tab_id: Option<String>,
}

impl TabManager {
    pub fn create_tab_entry(&mut self, url: String, is_private: bool) -> TabInfo {
        let id = Uuid::new_v4().to_string();
        let is_internal = url.starts_with("velo://");
        let title = if is_private && url == "velo://newtab" {
            "Приватная вкладка".to_string()
        } else if url == "velo://newtab" {
            "Новая вкладка".to_string()
        } else if url == "velo://settings" {
            "Настройки".to_string()
        } else if url == "velo://bookmarks" {
            "Закладки".to_string()
        } else if url == "velo://history" {
            "История".to_string()
        } else if url == "velo://downloads" {
            "Загрузки".to_string()
        } else if url == "velo://passwords" {
            "Пароли".to_string()
        } else {
            url.clone()
        };

        let tab = TabInfo {
            id: id.clone(),
            webview_label: format!("tab-{}", id.replace('-', "")),
            title,
            url,
            favicon: None,
            is_loading: !is_internal,
            is_private,
            is_internal,
            can_go_back: false,
            can_go_forward: false,
            zoom_factor: 1.0,
            error_message: None,
        };
        self.tabs.push(tab.clone());
        self.active_tab_id = Some(id);
        tab
    }

    pub fn get_tab(&self, id: &str) -> Option<&TabInfo> {
        self.tabs.iter().find(|t| t.id == id)
    }

    pub fn get_tab_mut(&mut self, id: &str) -> Option<&mut TabInfo> {
        self.tabs.iter_mut().find(|t| t.id == id)
    }

    pub fn remove_tab(&mut self, id: &str) -> Option<TabInfo> {
        let idx = self.tabs.iter().position(|t| t.id == id)?;
        let removed = self.tabs.remove(idx);

        if self.active_tab_id.as_deref() == Some(id) {
            if self.tabs.is_empty() {
                self.active_tab_id = None;
            } else {
                let next_idx = idx.min(self.tabs.len() - 1);
                self.active_tab_id = Some(self.tabs[next_idx].id.clone());
            }
        }
        Some(removed)
    }

    pub fn reorder(&mut self, from_index: usize, to_index: usize) -> bool {
        if from_index >= self.tabs.len() || to_index >= self.tabs.len() {
            return false;
        }
        let item = self.tabs.remove(from_index);
        self.tabs.insert(to_index, item);
        true
    }
}

pub fn save_closed_tab(db: &Database, tab: &TabInfo) -> Result<(), DbError> {
    if tab.is_private || tab.url == "velo://newtab" {
        return Ok(());
    }
    db.with_conn(|conn| {
        conn.execute(
            "INSERT INTO recently_closed_tabs (url, title, favicon) VALUES (?1, ?2, ?3);",
            rusqlite::params![tab.url, tab.title, tab.favicon],
        )?;
        // Keep last 50 closed tabs
        conn.execute(
            "DELETE FROM recently_closed_tabs WHERE id NOT IN (
                SELECT id FROM recently_closed_tabs ORDER BY id DESC LIMIT 50
            );",
            [],
        )?;
        Ok(())
    })
}

pub fn pop_last_closed_tab(db: &Database) -> Result<Option<ClosedTabRecord>, DbError> {
    db.with_tx(|tx| {
        let mut stmt = tx.prepare(
            "SELECT id, url, title, favicon, closed_at
             FROM recently_closed_tabs
             ORDER BY id DESC LIMIT 1;",
        )?;
        let record = stmt
            .query_row([], |row| {
                Ok(ClosedTabRecord {
                    id: row.get(0)?,
                    url: row.get(1)?,
                    title: row.get(2)?,
                    favicon: row.get(3)?,
                    closed_at: row.get(4)?,
                })
            })
            .ok();

        if let Some(ref rec) = record {
            tx.execute("DELETE FROM recently_closed_tabs WHERE id = ?1;", [rec.id])?;
        }
        Ok(record)
    })
}
