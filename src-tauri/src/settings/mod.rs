use crate::database::{Database, DbError};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserSettings {
    // General
    pub startup_behavior: String,      // "newtab" | "homepage"
    pub homepage: String,              // e.g. "velo://newtab" or "https://..."
    pub search_engine: String,         // "google" | "bing" | "duckduckgo" | "startpage"
    // Appearance
    pub theme: String,                 // "light" | "dark" | "system"
    pub density: String,               // "comfortable" | "compact"
    pub tab_layout: String,            // "horizontal"
    pub show_bookmark_bar: bool,
    // Privacy
    pub block_third_party_cookies: bool,
    pub block_popups: bool,
    pub enable_local_filter: bool,
    pub send_do_not_track: bool,
    // Downloads
    pub download_dir: String,
    pub ask_where_to_save: bool,
    // Advanced
    pub hardware_acceleration: bool,
    pub suspend_inactive_tabs: bool,
}

impl Default for BrowserSettings {
    fn default() -> Self {
        let default_dl = dirs::download_dir()
            .unwrap_or_else(|| dirs::home_dir().unwrap_or_default().join("Downloads"))
            .to_string_lossy()
            .to_string();

        Self {
            startup_behavior: "newtab".to_string(),
            homepage: "velo://newtab".to_string(),
            search_engine: "google".to_string(),
            theme: "system".to_string(),
            density: "comfortable".to_string(),
            tab_layout: "horizontal".to_string(),
            show_bookmark_bar: true,
            block_third_party_cookies: true,
            block_popups: true,
            enable_local_filter: false,
            send_do_not_track: true,
            download_dir: default_dl,
            ask_where_to_save: false,
            hardware_acceleration: true,
            suspend_inactive_tabs: true,
        }
    }
}

pub fn load_settings(db: &Database) -> Result<BrowserSettings, DbError> {
    let defaults = BrowserSettings::default();
    let map: HashMap<String, String> = db.with_conn(|conn| {
        let mut stmt = conn.prepare("SELECT key, value FROM settings;")?;
        let rows = stmt.query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })?;
        let mut m = HashMap::new();
        for item in rows.flatten() {
            m.insert(item.0, item.1);
        }
        Ok(m)
    })?;

    let get_str = |k: &str, fallback: String| map.get(k).cloned().unwrap_or(fallback);
    let get_bool = |k: &str, fallback: bool| {
        map.get(k)
            .map(|v| v == "true" || v == "1")
            .unwrap_or(fallback)
    };

    Ok(BrowserSettings {
        startup_behavior: get_str("startup_behavior", defaults.startup_behavior),
        homepage: get_str("homepage", defaults.homepage),
        search_engine: get_str("search_engine", defaults.search_engine),
        theme: match get_str("theme", defaults.theme.clone()).as_str() {
            "light" | "dark" | "cream" | "black" | "system" => {
                get_str("theme", defaults.theme.clone())
            }
            _ => defaults.theme,
        },
        density: get_str("density", defaults.density),
        tab_layout: get_str("tab_layout", defaults.tab_layout),
        show_bookmark_bar: get_bool("show_bookmark_bar", defaults.show_bookmark_bar),
        block_third_party_cookies: get_bool(
            "block_third_party_cookies",
            defaults.block_third_party_cookies,
        ),
        block_popups: get_bool("block_popups", defaults.block_popups),
        enable_local_filter: get_bool("enable_local_filter", defaults.enable_local_filter),
        send_do_not_track: get_bool("send_do_not_track", defaults.send_do_not_track),
        download_dir: get_str("download_dir", defaults.download_dir),
        ask_where_to_save: get_bool("ask_where_to_save", defaults.ask_where_to_save),
        hardware_acceleration: get_bool("hardware_acceleration", defaults.hardware_acceleration),
        suspend_inactive_tabs: get_bool("suspend_inactive_tabs", defaults.suspend_inactive_tabs),
    })
}

pub fn save_settings(db: &Database, settings: &BrowserSettings) -> Result<(), DbError> {
    let pairs: Vec<(&str, String)> = vec![
        ("startup_behavior", settings.startup_behavior.clone()),
        ("homepage", settings.homepage.clone()),
        ("search_engine", settings.search_engine.clone()),
        ("theme", settings.theme.clone()),
        ("density", settings.density.clone()),
        ("tab_layout", settings.tab_layout.clone()),
        ("show_bookmark_bar", settings.show_bookmark_bar.to_string()),
        (
            "block_third_party_cookies",
            settings.block_third_party_cookies.to_string(),
        ),
        ("block_popups", settings.block_popups.to_string()),
        (
            "enable_local_filter",
            settings.enable_local_filter.to_string(),
        ),
        ("send_do_not_track", settings.send_do_not_track.to_string()),
        ("download_dir", settings.download_dir.clone()),
        ("ask_where_to_save", settings.ask_where_to_save.to_string()),
        (
            "hardware_acceleration",
            settings.hardware_acceleration.to_string(),
        ),
        (
            "suspend_inactive_tabs",
            settings.suspend_inactive_tabs.to_string(),
        ),
    ];

    db.with_tx(|tx| {
        for (k, v) in pairs {
            tx.execute(
                "INSERT INTO settings (key, value, updated_at) VALUES (?1, ?2, datetime('now'))
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now');",
                rusqlite::params![k, v],
            )?;
        }
        Ok(())
    })
}

pub fn reset_settings(db: &Database) -> Result<BrowserSettings, DbError> {
    let defaults = BrowserSettings::default();
    save_settings(db, &defaults)?;
    Ok(defaults)
}
