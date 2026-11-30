use crate::bookmarks::{self, Bookmark, BookmarkFolder, BookmarkTree};
use crate::browser::{self, AppState, RuntimeInfo};
use crate::downloads::{self, DownloadItem};
use crate::history::{self, HistoryEntry, QuickAccessItem};
use crate::menu::{self, MenuEntry};
use crate::navigation::{self, ResolvedTarget, SearchEngine};
use crate::profile_bundle::{self, ImportResult};
use crate::settings::{self, BrowserSettings};
use crate::suggestions::{self, Suggestion};
use crate::tabs::{self, TabInfo};
use crate::updates::{self, UpdateInfo};
use crate::vault::{self, CredentialSummary, VaultStatus};
use serde::Serialize;
use tauri::{AppHandle, Manager, State};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TabsSnapshot {
    pub tabs: Vec<TabInfo>,
    pub active_tab_id: Option<String>,
}

#[tauri::command]
pub fn get_tabs_state(state: State<'_, AppState>) -> TabsSnapshot {
    let mgr = state.tabs.lock().unwrap_or_else(|e| e.into_inner());
    TabsSnapshot {
        tabs: mgr.tabs.clone(),
        active_tab_id: mgr.active_tab_id.clone(),
    }
}

#[tauri::command]
pub async fn create_tab(
    app: AppHandle,
    url: Option<String>,
    is_private: Option<bool>,
) -> Result<TabInfo, String> {
    let state = app.state::<AppState>();
    let target_raw = url.unwrap_or_else(|| "velo://newtab".to_string());
    let private_flag = is_private.unwrap_or(false);

    let engine = {
        let s = state.settings.lock().unwrap_or_else(|e| e.into_inner());
        SearchEngine::from_str_or_default(&s.search_engine)
    };
    let resolved = navigation::resolve_address_input(&target_raw, &engine)?;

    let tab = {
        let mut mgr = state.tabs.lock().unwrap_or_else(|e| e.into_inner());
        let initial_str = match &resolved {
            ResolvedTarget::Internal { page } => page.clone(),
            ResolvedTarget::External { url } => url.clone(),
        };
        mgr.create_tab_entry(initial_str, private_flag)
    };

    if let ResolvedTarget::External { url } = resolved {
        let parsed = url::Url::parse(&url).map_err(|e| e.to_string())?;
        browser::ensure_tab_webview(&app, &tab, parsed)?;
    } else {
        browser::sync_layout(&app);
    }

    browser::emit_tabs_state(&app);
    Ok(tab)
}

#[tauri::command]
pub async fn navigate_tab(
    app: AppHandle,
    tab_id: String,
    input: String,
) -> Result<TabInfo, String> {
    let state = app.state::<AppState>();
    let engine = {
        let s = state.settings.lock().unwrap_or_else(|e| e.into_inner());
        SearchEngine::from_str_or_default(&s.search_engine)
    };
    let resolved = navigation::resolve_address_input(&input, &engine)?;

    let updated_tab = {
        let mut mgr = state.tabs.lock().unwrap_or_else(|e| e.into_inner());
        let tab = mgr
            .get_tab_mut(&tab_id)
            .ok_or_else(|| "Вкладка не найдена.".to_string())?;

        match &resolved {
            ResolvedTarget::Internal { page } => {
                tab.url = page.clone();
                tab.is_internal = true;
                tab.is_loading = false;
                tab.error_message = None;
                tab.title = match page.as_str() {
                    "velo://settings" => "Настройки".to_string(),
                    "velo://bookmarks" => "Закладки".to_string(),
                    "velo://history" => "История".to_string(),
                    "velo://downloads" => "Загрузки".to_string(),
                    "velo://passwords" => "Пароли".to_string(),
                    _ => if tab.is_private {
                        "Приватная вкладка".to_string()
                    } else {
                        "Новая вкладка".to_string()
                    },
                };
            }
            ResolvedTarget::External { url } => {
                tab.url = url.clone();
                tab.is_internal = false;
                tab.is_loading = true;
                tab.error_message = None;
            }
        }
        tab.clone()
    };

    match resolved {
        ResolvedTarget::External { url } => {
            let parsed = url::Url::parse(&url).map_err(|e| e.to_string())?;
            browser::ensure_tab_webview(&app, &updated_tab, parsed)?;
        }
        ResolvedTarget::Internal { .. } => {
            if let Some(wv) = app.get_webview(&updated_tab.webview_label) {
                let _ = wv.hide();
            }
            browser::sync_layout(&app);
        }
    }

    browser::emit_tabs_state(&app);
    Ok(updated_tab)
}

#[tauri::command]
pub async fn switch_tab(app: AppHandle, tab_id: String) -> Result<(), String> {
    let state = app.state::<AppState>();
    {
        let mut mgr = state.tabs.lock().unwrap_or_else(|e| e.into_inner());
        if mgr.get_tab(&tab_id).is_none() {
            return Err("Вкладка не найдена.".to_string());
        }
        mgr.active_tab_id = Some(tab_id);
    }
    browser::sync_layout(&app);
    browser::emit_tabs_state(&app);
    Ok(())
}

#[tauri::command]
pub async fn close_tab(app: AppHandle, tab_id: String) -> Result<(), String> {
    let state = app.state::<AppState>();
    let removed = {
        let mut mgr = state.tabs.lock().unwrap_or_else(|e| e.into_inner());
        mgr.remove_tab(&tab_id)
    };

    if let Some(tab) = removed {
        let _ = tabs::save_closed_tab(&state.db, &tab);
        if let Some(wv) = app.get_webview(&tab.webview_label) {
            let _ = wv.close();
        }
    }

    // Ensure at least one tab always exists
    let is_empty = {
        let mgr = state.tabs.lock().unwrap_or_else(|e| e.into_inner());
        mgr.tabs.is_empty()
    };
    if is_empty {
        let mut mgr = state.tabs.lock().unwrap_or_else(|e| e.into_inner());
        mgr.create_tab_entry("velo://newtab".to_string(), false);
    }

    browser::sync_layout(&app);
    browser::emit_tabs_state(&app);
    Ok(())
}

#[tauri::command]
pub async fn duplicate_tab(app: AppHandle, tab_id: String) -> Result<TabInfo, String> {
    let state = app.state::<AppState>();
    let source = {
        let mgr = state.tabs.lock().unwrap_or_else(|e| e.into_inner());
        mgr.get_tab(&tab_id)
            .cloned()
            .ok_or_else(|| "Исходная вкладка не найдена.".to_string())?
    };
    create_tab(app, Some(source.url), Some(source.is_private)).await
}

#[tauri::command]
pub fn reorder_tabs(app: AppHandle, from_index: usize, to_index: usize) -> Result<(), String> {
    let state = app.state::<AppState>();
    {
        let mut mgr = state.tabs.lock().unwrap_or_else(|e| e.into_inner());
        if !mgr.reorder(from_index, to_index) {
            return Err("Некорректные индексы вкладок.".to_string());
        }
    }
    browser::emit_tabs_state(&app);
    Ok(())
}

#[tauri::command]
pub async fn restore_closed_tab(app: AppHandle) -> Result<Option<TabInfo>, String> {
    let state = app.state::<AppState>();
    let closed = tabs::pop_last_closed_tab(&state.db).map_err(|e| e.to_string())?;
    if let Some(rec) = closed {
        let tab = create_tab(app, Some(rec.url), Some(false)).await?;
        return Ok(Some(tab));
    }
    Ok(None)
}

#[tauri::command]
pub fn tab_go_back(app: AppHandle, tab_id: String) -> Result<(), String> {
    let state = app.state::<AppState>();
    let label = {
        let mgr = state.tabs.lock().unwrap_or_else(|e| e.into_inner());
        mgr.get_tab(&tab_id)
            .map(|t| t.webview_label.clone())
            .ok_or_else(|| "Вкладка не найдена.".to_string())?
    };
    if let Some(wv) = app.get_webview(&label) {
        wv.eval("window.history.back()").map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn tab_go_forward(app: AppHandle, tab_id: String) -> Result<(), String> {
    let state = app.state::<AppState>();
    let label = {
        let mgr = state.tabs.lock().unwrap_or_else(|e| e.into_inner());
        mgr.get_tab(&tab_id)
            .map(|t| t.webview_label.clone())
            .ok_or_else(|| "Вкладка не найдена.".to_string())?
    };
    if let Some(wv) = app.get_webview(&label) {
        wv.eval("window.history.forward()").map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn tab_reload(app: AppHandle, tab_id: String) -> Result<(), String> {
    let state = app.state::<AppState>();
    let label = {
        let mgr = state.tabs.lock().unwrap_or_else(|e| e.into_inner());
        mgr.get_tab(&tab_id)
            .map(|t| t.webview_label.clone())
            .ok_or_else(|| "Вкладка не найдена.".to_string())?
    };
    if let Some(wv) = app.get_webview(&label) {
        wv.eval("window.location.reload()").map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn tab_set_zoom(app: AppHandle, tab_id: String, zoom_factor: f64) -> Result<f64, String> {
    let clamped = zoom_factor.clamp(0.25, 3.0);
    let state = app.state::<AppState>();
    let label = {
        let mut mgr = state.tabs.lock().unwrap_or_else(|e| e.into_inner());
        let tab = mgr
            .get_tab_mut(&tab_id)
            .ok_or_else(|| "Вкладка не найдена.".to_string())?;
        tab.zoom_factor = clamped;
        tab.webview_label.clone()
    };
    if let Some(wv) = app.get_webview(&label) {
        wv.set_zoom(clamped).map_err(|e| e.to_string())?;
    }
    browser::emit_tabs_state(&app);
    Ok(clamped)
}

#[tauri::command]
pub fn tab_find_in_page(app: AppHandle, tab_id: String, query: String) -> Result<(), String> {
    let state = app.state::<AppState>();
    let label = {
        let mgr = state.tabs.lock().unwrap_or_else(|e| e.into_inner());
        mgr.get_tab(&tab_id)
            .map(|t| t.webview_label.clone())
            .ok_or_else(|| "Вкладка не найдена.".to_string())?
    };
    if let Some(wv) = app.get_webview(&label) {
        let escaped = serde_json::to_string(&query).map_err(|e| e.to_string())?;
        wv.eval(&format!("window.find({escaped}, false, false, true);"))
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn set_chrome_height(app: AppHandle, height: f64) {
    let state = app.state::<AppState>();
    // The upper bound must leave room for a full dropdown menu, not just the
    // toolbar. It is still capped against the window so a stray value cannot
    // collapse the website area to nothing.
    let (_, win_h) = browser::get_logical_window_size(&app);
    let upper = (win_h - 96.0).max(260.0);
    if let Ok(mut h) = state.chrome_height.lock() {
        *h = height.clamp(48.0, upper);
    }
    browser::sync_layout(&app);
}

// --- Bookmarks ---

#[tauri::command]
pub fn get_bookmarks(state: State<'_, AppState>) -> Result<BookmarkTree, String> {
    bookmarks::list_all(&state.db).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn add_bookmark(
    state: State<'_, AppState>,
    folder_id: String,
    title: String,
    url: String,
    favicon: Option<String>,
) -> Result<Bookmark, String> {
    bookmarks::add_bookmark(&state.db, &folder_id, &title, &url, favicon.as_deref())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_bookmark(
    state: State<'_, AppState>,
    id: String,
    title: String,
    url: String,
    folder_id: String,
) -> Result<(), String> {
    bookmarks::update_bookmark(&state.db, &id, &title, &url, &folder_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_bookmark(state: State<'_, AppState>, id: String) -> Result<(), String> {
    bookmarks::delete_bookmark(&state.db, &id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_bookmark_folder(
    state: State<'_, AppState>,
    name: String,
    parent_id: Option<String>,
) -> Result<BookmarkFolder, String> {
    bookmarks::create_folder(&state.db, &name, parent_id.as_deref()).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn rename_bookmark_folder(
    state: State<'_, AppState>,
    id: String,
    name: String,
) -> Result<(), String> {
    bookmarks::rename_folder(&state.db, &id, &name).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_bookmark_folder(state: State<'_, AppState>, id: String) -> Result<(), String> {
    bookmarks::delete_folder(&state.db, &id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn search_bookmarks(state: State<'_, AppState>, query: String) -> Result<Vec<Bookmark>, String> {
    bookmarks::search_bookmarks(&state.db, &query).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn export_bookmarks_html(state: State<'_, AppState>) -> Result<String, String> {
    bookmarks::export_html(&state.db).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn import_bookmarks_html(
    state: State<'_, AppState>,
    html: String,
    folder_id: String,
) -> Result<usize, String> {
    bookmarks::import_html(&state.db, &html, &folder_id).map_err(|e| e.to_string())
}

// --- History & Quick Access ---

#[tauri::command]
pub fn get_history(
    state: State<'_, AppState>,
    query: Option<String>,
    limit: Option<i64>,
) -> Result<Vec<HistoryEntry>, String> {
    history::list_history(&state.db, query.as_deref(), limit.unwrap_or(300))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_frequently_visited(
    state: State<'_, AppState>,
    limit: Option<i64>,
) -> Result<Vec<HistoryEntry>, String> {
    history::list_frequently_visited(&state.db, limit.unwrap_or(8)).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_history_entry(state: State<'_, AppState>, id: i64) -> Result<(), String> {
    history::delete_entry(&state.db, id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn clear_history(state: State<'_, AppState>, period: String) -> Result<usize, String> {
    history::clear_by_period(&state.db, &period).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_quick_access(state: State<'_, AppState>) -> Result<Vec<QuickAccessItem>, String> {
    history::list_quick_access(&state.db).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_quick_access(
    state: State<'_, AppState>,
    id: Option<String>,
    title: String,
    url: String,
) -> Result<QuickAccessItem, String> {
    history::upsert_quick_access(&state.db, id.as_deref(), &title, &url)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_quick_access(state: State<'_, AppState>, id: String) -> Result<(), String> {
    history::delete_quick_access(&state.db, &id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn reorder_quick_access(
    state: State<'_, AppState>,
    ordered_ids: Vec<String>,
) -> Result<(), String> {
    history::reorder_quick_access(&state.db, &ordered_ids).map_err(|e| e.to_string())
}

// --- Downloads ---

#[tauri::command]
pub fn get_downloads(state: State<'_, AppState>) -> Result<Vec<DownloadItem>, String> {
    downloads::list_downloads(&state.db).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn remove_download(state: State<'_, AppState>, id: String) -> Result<(), String> {
    downloads::remove_download(&state.db, &id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn cancel_download(state: State<'_, AppState>, id: String) -> Result<(), String> {
    downloads::cancel_download_record(&state.db, &id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn clear_downloads(state: State<'_, AppState>) -> Result<(), String> {
    downloads::clear_downloads(&state.db).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn open_download_file(path: String) -> Result<(), String> {
    downloads::open_downloaded_file(&path)
}

#[tauri::command]
pub fn open_download_folder(path: String) -> Result<(), String> {
    downloads::open_download_folder(&path)
}

// --- Settings & Runtime Info ---

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> BrowserSettings {
    state
        .settings
        .lock()
        .map(|s| s.clone())
        .unwrap_or_default()
}

#[tauri::command]
pub fn update_settings(
    state: State<'_, AppState>,
    new_settings: BrowserSettings,
) -> Result<BrowserSettings, String> {
    settings::save_settings(&state.db, &new_settings).map_err(|e| e.to_string())?;
    if let Ok(mut guard) = state.settings.lock() {
        *guard = new_settings.clone();
    }
    Ok(new_settings)
}

#[tauri::command]
pub fn reset_settings(state: State<'_, AppState>) -> Result<BrowserSettings, String> {
    let defaults = settings::reset_settings(&state.db).map_err(|e| e.to_string())?;
    if let Ok(mut guard) = state.settings.lock() {
        *guard = defaults.clone();
    }
    Ok(defaults)
}

// --- Password vault ---
//
// These are `async` on purpose: Argon2id derivation takes ~100-200 ms and would
// otherwise block the WebView2 IPC thread, freezing the chrome UI mid-animation.

#[tauri::command]
pub fn vault_status(state: State<'_, AppState>) -> Result<VaultStatus, String> {
    let v = state.vault.lock().map_err(|e| e.to_string())?;
    vault::status(&state.db, &v).map_err(String::from)
}

#[tauri::command]
pub async fn vault_create(app: AppHandle, master_password: String) -> Result<VaultStatus, String> {
    let state = app.state::<AppState>();
    let mut v = state.vault.lock().map_err(|e| e.to_string())?;
    vault::create(&state.db, &mut v, &master_password).map_err(String::from)
}

#[tauri::command]
pub async fn vault_unlock(app: AppHandle, master_password: String) -> Result<VaultStatus, String> {
    let state = app.state::<AppState>();
    let mut v = state.vault.lock().map_err(|e| e.to_string())?;
    vault::unlock(&state.db, &mut v, &master_password).map_err(String::from)
}

#[tauri::command]
pub fn vault_lock(state: State<'_, AppState>) -> Result<VaultStatus, String> {
    let mut v = state.vault.lock().map_err(|e| e.to_string())?;
    vault::lock(&state.db, &mut v).map_err(String::from)
}

#[tauri::command]
pub fn list_credentials(
    state: State<'_, AppState>,
    origin: Option<String>,
) -> Result<Vec<CredentialSummary>, String> {
    let v = state.vault.lock().map_err(|e| e.to_string())?;
    vault::list_credentials(&state.db, &v, origin.as_deref()).map_err(String::from)
}

#[tauri::command]
pub fn save_credential(
    state: State<'_, AppState>,
    origin: String,
    username: String,
    password: String,
) -> Result<CredentialSummary, String> {
    let v = state.vault.lock().map_err(|e| e.to_string())?;
    vault::save_credential(&state.db, &v, &origin, &username, &password).map_err(String::from)
}

#[tauri::command]
pub fn reveal_credential(state: State<'_, AppState>, id: String) -> Result<String, String> {
    let v = state.vault.lock().map_err(|e| e.to_string())?;
    vault::reveal_credential(&state.db, &v, &id).map_err(String::from)
}

#[tauri::command]
pub fn delete_credential(state: State<'_, AppState>, id: String) -> Result<(), String> {
    let v = state.vault.lock().map_err(|e| e.to_string())?;
    vault::delete_credential(&state.db, &v, &id).map_err(String::from)
}

#[tauri::command]
pub fn export_vault(state: State<'_, AppState>) -> Result<String, String> {
    let v = state.vault.lock().map_err(|e| e.to_string())?;
    vault::export_envelope(&state.db, &v).map_err(String::from)
}

// --- Omnibox suggestions ---

#[tauri::command]
pub fn get_suggestions(
    state: State<'_, AppState>,
    query: String,
    limit: Option<usize>,
) -> Result<Vec<Suggestion>, String> {
    let engine = {
        let s = state.settings.lock().map_err(|e| e.to_string())?;
        SearchEngine::from_str_or_default(&s.search_engine)
    };
    suggestions::suggest(&state.db, &query, &engine, limit.unwrap_or(8)).map_err(|e| e.to_string())
}

// --- Favicon cache ---

/// Returns cached favicon data-URLs keyed by host. Missing hosts are simply absent.
#[tauri::command]
pub fn get_favicons(state: State<'_, AppState>, hosts: Vec<String>) -> Result<Vec<(String, String)>, String> {
    if hosts.is_empty() {
        return Ok(Vec::new());
    }
    state
        .db
        .with_conn(|conn| {
            let mut stmt = conn.prepare("SELECT data FROM favicons WHERE host = ?1;")?;
            let mut out = Vec::new();
            for host in &hosts {
                if let Ok(data) = stmt.query_row([host], |row| row.get::<_, String>(0)) {
                    out.push((host.clone(), data));
                }
            }
            Ok(out)
        })
        .map_err(|e| e.to_string())
}

/// Stores a favicon payload for a host. The happy path fetches over HTTPS in the
/// frontend, so this never triggers a background network request on its own.
#[tauri::command]
pub fn cache_favicon(state: State<'_, AppState>, host: String, data: String) -> Result<(), String> {
    // Guard against unbounded growth: favicons are tiny, but a hostile page could
    // try to push megabytes through here.
    if data.len() > 64 * 1024 {
        return Err("Значок сайта слишком большой для кэша.".to_string());
    }
    state
        .db
        .with_conn(|conn| {
            conn.execute(
                "INSERT INTO favicons (host, data, fetched_at) VALUES (?1, ?2, datetime('now'))
                 ON CONFLICT(host) DO UPDATE SET data = excluded.data, fetched_at = datetime('now');",
                rusqlite::params![host, data],
            )?;
            Ok(())
        })
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn export_profile_bundle(state: State<'_, AppState>, export_password: String) -> Result<String, String> {
    profile_bundle::export(&state.db, &export_password).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn import_profile_bundle(
    state: State<'_, AppState>,
    export_password: String,
    bundle: String,
    replace: Option<bool>,
) -> Result<ImportResult, String> {
    profile_bundle::import(&state.db, &export_password, &bundle, replace.unwrap_or(false))
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn check_for_updates() -> Result<UpdateInfo, String> {
    updates::check().await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn install_update() -> Result<UpdateInfo, String> {
    updates::download_and_launch().await.map_err(|e| e.to_string())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteDiagnostics {
    pub host: String,
    pub profile: String,
    pub local_filter_blocked: bool,
    pub webview2_version: String,
    pub regular_storage: bool,
    pub recommendation: String,
}

#[tauri::command]
pub fn get_site_diagnostics(state: State<'_, AppState>, host: String) -> SiteDiagnostics {
    let host = host.trim().to_lowercase();
    let filter_blocked = state
        .privacy
        .lock()
        .map(|p| p.is_host_blocked(&host))
        .unwrap_or(false);
    let profile = state
        .privacy
        .lock()
        .map(|p| p.regular_profile_dir.to_string_lossy().to_string())
        .unwrap_or_else(|_| "неизвестно".to_string());
    let recommendation = if filter_blocked {
        "Домен блокируется локальным фильтром VELO. Отключите правило для проверки.".to_string()
    } else if host.contains("pinterest") || host.contains("pinimg") {
        "Используется постоянный профиль WebView2. Если сайт недоступен, причина может быть в текущей сети или региональном ограничении; VELO не включает скрытый обход блокировок.".to_string()
    } else {
        "Постоянные cookies и localStorage включены для обычных вкладок.".to_string()
    };
    SiteDiagnostics {
        host,
        profile: profile.clone(),
        local_filter_blocked: filter_blocked,
        webview2_version: browser::detect_webview2_version(),
        regular_storage: true,
        recommendation,
    }
}

#[tauri::command]
pub async fn show_menu(
    app: AppHandle,
    request_id: String,
    x: f64,
    y: f64,
    width: f64,
    entries: Vec<MenuEntry>,
) -> Result<(), String> {
    menu::show(&app, request_id, x, y, width, entries)
}

#[tauri::command]
pub fn hide_menu(app: AppHandle) {
    menu::hide(&app);
}

/// Invoked by the menu surface itself when a row is chosen.
#[tauri::command]
pub fn menu_select(app: AppHandle, entry_id: String) {
    menu::select(&app, &entry_id);
}

#[tauri::command]
pub fn get_runtime_info(state: State<'_, AppState>) -> RuntimeInfo {
    let filter_rules_count = state
        .privacy
        .lock()
        .map(|p| p.filter_rules_count())
        .unwrap_or(0);

    RuntimeInfo {
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        build_number: "2026.11.28".to_string(),
        webview2_version: browser::detect_webview2_version(),
        platform: format!("{} {}", std::env::consts::OS, std::env::consts::ARCH),
        filter_rules_count,
    }
}
