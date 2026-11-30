use crate::database::Database;
use crate::downloads;
use crate::history;
use crate::navigation;
use crate::privacy::PrivacyManager;
use crate::settings::{self, BrowserSettings};
use crate::tabs::{TabInfo, TabManager};
use crate::vault::VaultState;
use serde::Serialize;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use tauri::webview::{DownloadEvent, PageLoadEvent, WebviewBuilder};
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, WebviewUrl};

pub const CHROME_WEBVIEW_LABEL: &str = "chrome-ui";
pub const MAIN_WINDOW_LABEL: &str = "main";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeInfo {
    pub app_version: String,
    pub build_number: String,
    pub webview2_version: String,
    pub platform: String,
    pub filter_rules_count: usize,
}

pub struct AppState {
    pub db: Arc<Database>,
    pub tabs: Mutex<TabManager>,
    pub settings: Mutex<BrowserSettings>,
    pub privacy: Mutex<PrivacyManager>,
    pub chrome_height: Mutex<f64>,
    pub vault: Mutex<VaultState>,
    /// Request id of the currently open overlay menu, if any.
    pub menu_request: Mutex<Option<String>>,
    /// When the overlay menu was last shown, used to ignore the focus loss that
    /// can arrive while the window is still being raised.
    pub menu_shown_at: Mutex<Option<std::time::Instant>>,
}

impl AppState {
    pub fn new(app_data_dir: PathBuf) -> Result<Self, String> {
        let db = Arc::new(Database::init(&app_data_dir).map_err(|e| e.to_string())?);
        let loaded_settings = settings::load_settings(&db).unwrap_or_default();
        let privacy = PrivacyManager::new(&app_data_dir);

        Ok(Self {
            db,
            tabs: Mutex::new(TabManager::default()),
            settings: Mutex::new(loaded_settings),
            privacy: Mutex::new(privacy),
            chrome_height: Mutex::new(112.0),
            vault: Mutex::new(VaultState::default()),
            menu_request: Mutex::new(None),
            menu_shown_at: Mutex::new(None),
        })
    }
}

/// Computes logical window dimensions at the current Windows DPI scale factor.
pub fn get_logical_window_size(app: &AppHandle) -> (f64, f64) {
    if let Some(win) = app.get_window(MAIN_WINDOW_LABEL) {
        if let Ok(phys) = win.inner_size() {
            let scale = win.scale_factor().unwrap_or(1.0);
            let logical = phys.to_logical::<f64>(scale);
            return (logical.width.max(320.0), logical.height.max(240.0));
        }
    }
    (1280.0, 820.0)
}

/// Synchronizes layout bounds of `chrome-ui` and the active website child webview.
/// When the active tab is an internal `velo://` page, `chrome-ui` expands to full window
/// and all website webviews are hidden. When external, `chrome-ui` occupies the top bar
/// (`chrome_height`) and the active website webview fills the remaining area.
pub fn sync_layout(app: &AppHandle) {
    let state = app.state::<AppState>();
    let (win_w, win_h) = get_logical_window_size(app);
    let chrome_h = *state.chrome_height.lock().unwrap_or_else(|e| e.into_inner());

    let active_tab: Option<TabInfo> = {
        let mgr = state.tabs.lock().unwrap_or_else(|e| e.into_inner());
        mgr.active_tab_id
            .as_deref()
            .and_then(|id| mgr.get_tab(id).cloned())
    };

    let all_labels: Vec<String> = {
        let mgr = state.tabs.lock().unwrap_or_else(|e| e.into_inner());
        mgr.tabs.iter().map(|t| t.webview_label.clone()).collect()
    };

    match active_tab {
        Some(tab) if !tab.is_internal && tab.error_message.is_none() => {
            // Order matters here. Resizing the chrome down to toolbar height
            // *before* the incoming website webview has painted exposes the bare
            // native window for a frame or two, which reads as a white flash.
            // So: position/size/show the incoming webview first, give it a frame
            // to paint, and only then shrink the chrome down to the toolbar.
            for label in &all_labels {
                if let Some(wv) = app.get_webview(label) {
                    if *label == tab.webview_label {
                        let _ = wv.set_position(LogicalPosition::new(0.0, chrome_h));
                        let _ = wv.set_size(LogicalSize::new(win_w, (win_h - chrome_h).max(1.0)));
                        let _ = wv.show();
                    } else {
                        let _ = wv.hide();
                    }
                }
            }
            if let Some(chrome) = app.get_webview(CHROME_WEBVIEW_LABEL) {
                let _ = chrome.set_position(LogicalPosition::new(0.0, 0.0));
                let _ = chrome.set_size(LogicalSize::new(win_w, chrome_h));
            }
        }
        _ => {
            // Reverse order for the same reason: expand the chrome to fill the
            // window before hiding the website webview, so the area it vacates is
            // never unpainted.
            if let Some(chrome) = app.get_webview(CHROME_WEBVIEW_LABEL) {
                let _ = chrome.set_position(LogicalPosition::new(0.0, 0.0));
                let _ = chrome.set_size(LogicalSize::new(win_w, win_h));
            }
            for label in all_labels {
                if let Some(wv) = app.get_webview(&label) {
                    let _ = wv.hide();
                }
            }
        }
    }
}

/// Spawns or navigates a real child WebView2 instance for an external website tab.
/// MUST be invoked from async commands to avoid WebView2 synchronous creation deadlocks on Windows.
pub fn ensure_tab_webview(
    app: &AppHandle,
    tab: &TabInfo,
    target_url: url::Url,
) -> Result<(), String> {
    if let Some(existing) = app.get_webview(&tab.webview_label) {
        existing.navigate(target_url).map_err(|e| e.to_string())?;
        sync_layout(app);
        return Ok(());
    }

    let window = app
        .get_window(MAIN_WINDOW_LABEL)
        .ok_or_else(|| "Главное окно VELO не найдено.".to_string())?;

    let state = app.state::<AppState>();
    let (win_w, win_h) = get_logical_window_size(app);
    let chrome_h = *state.chrome_height.lock().unwrap_or_else(|e| e.into_inner());

    let profile_dir = {
        let priv_mgr = state.privacy.lock().unwrap_or_else(|e| e.into_inner());
        if tab.is_private {
            priv_mgr.ensure_private_profile_dir()
        } else {
            priv_mgr.regular_profile_dir.clone()
        }
    };

    let tab_id_nav = tab.id.clone();
    let app_nav = app.clone();
    let is_private_load = tab.is_private;
    let tab_id_load = tab.id.clone();
    let app_load = app.clone();
    let tab_id_title = tab.id.clone();
    let app_title = app.clone();
    let app_dl = app.clone();

    let builder = WebviewBuilder::new(&tab.webview_label, WebviewUrl::External(target_url))
        // Match the native window and chrome surface while WebView2 creates its
        // first document. This prevents the default white WebView2 background
        // from appearing for a frame during a tab switch or first navigation.
        .background_color({
            let theme = state.settings.lock().unwrap_or_else(|e| e.into_inner()).theme.clone();
            match theme.as_str() {
                "black" => tauri::webview::Color(0, 0, 0, 255),
                "cream" => tauri::webview::Color(243, 235, 221, 255),
                "light" => tauri::webview::Color(244, 247, 255, 255),
                _ => tauri::webview::Color(17, 24, 39, 255),
            }
        })
        .data_directory(profile_dir)
        .incognito(tab.is_private)
        .zoom_hotkeys_enabled(true)
        .on_navigation(move |url| {
            if !navigation::is_navigation_allowed(url) {
                return false;
            }
            let st = app_nav.state::<AppState>();
            let filter_enabled = st
                .settings
                .lock()
                .map(|s| s.enable_local_filter)
                .unwrap_or(false);
            if filter_enabled {
                if let Some(host) = url.host_str() {
                    let blocked = st
                        .privacy
                        .lock()
                        .map(|p| p.is_host_blocked(host))
                        .unwrap_or(false);
                    if blocked {
                        log::info!("VELO local filter blocked navigation to host: {}", host);
                        return false;
                    }
                }
            }

            if let Ok(mut mgr) = st.tabs.lock() {
                if let Some(t) = mgr.get_tab_mut(&tab_id_nav) {
                    t.url = url.to_string();
                    t.is_internal = false;
                    t.is_loading = true;
                    t.error_message = None;
                }
            }
            emit_tabs_state(&app_nav);
            true
        })
        .on_page_load(move |_wv, payload| {
            let st = app_load.state::<AppState>();
            let url_str = payload.url().to_string();
            match payload.event() {
                PageLoadEvent::Started => {
                    if let Ok(mut mgr) = st.tabs.lock() {
                        if let Some(t) = mgr.get_tab_mut(&tab_id_load) {
                            t.url = url_str;
                            t.is_loading = true;
                            t.error_message = None;
                        }
                    }
                }
                PageLoadEvent::Finished => {
                    let mut recorded_title = url_str.clone();
                    if let Ok(mut mgr) = st.tabs.lock() {
                        if let Some(t) = mgr.get_tab_mut(&tab_id_load) {
                            t.url = url_str.clone();
                            t.is_loading = false;
                            recorded_title = t.title.clone();
                        }
                    }
                    let _ = history::record_visit(
                        &st.db,
                        &url_str,
                        &recorded_title,
                        None,
                        is_private_load,
                    );
                }
            }
            emit_tabs_state(&app_load);
        })
        .on_document_title_changed(move |_wv, title| {
            let st = app_title.state::<AppState>();
            if let Ok(mut mgr) = st.tabs.lock() {
                if let Some(t) = mgr.get_tab_mut(&tab_id_title) {
                    if !title.trim().is_empty() {
                        t.title = title;
                    }
                }
            }
            emit_tabs_state(&app_title);
        })
        .on_download(move |_wv, event| {
            let st = app_dl.state::<AppState>();
            match event {
                DownloadEvent::Requested { url, destination } => {
                    let dl_dir = st
                        .settings
                        .lock()
                        .map(|s| PathBuf::from(&s.download_dir))
                        .unwrap_or_else(|_| dirs::download_dir().unwrap_or_default());
                    let _ = std::fs::create_dir_all(&dl_dir);

                    let filename = destination
                        .file_name()
                        .and_then(|n| n.to_str())
                        .unwrap_or("download.bin")
                        .to_string();
                    let target = dl_dir.join(&filename);
                    *destination = target.clone();

                    let id = uuid::Uuid::new_v4().to_string();
                    let _ = downloads::record_download_start(
                        &st.db,
                        &id,
                        url.as_str(),
                        &filename,
                        &target.to_string_lossy(),
                    );
                    let _ = app_dl.emit("velo:downloads-updated", ());
                    true
                }
                DownloadEvent::Finished { url, path, success } => {
                    let save_path = path
                        .map(|p| p.to_string_lossy().to_string())
                        .unwrap_or_default();
                    let _ = downloads::mark_download_finished(&st.db, url.as_str(), &save_path, success);
                    let _ = app_dl.emit("velo:downloads-updated", ());
                    true
                }
                _ => true,
            }
        });

    window
        .add_child(
            builder,
            LogicalPosition::new(0.0, chrome_h),
            LogicalSize::new(win_w, (win_h - chrome_h).max(1.0)),
        )
        .map_err(|e| format!("Не удалось создать WebView2 для вкладки: {e}"))?;

    sync_layout(app);
    Ok(())
}

pub fn emit_tabs_state(app: &AppHandle) {
    let state = app.state::<AppState>();
    let (tabs, active_tab_id) = {
        let mgr = state.tabs.lock().unwrap_or_else(|e| e.into_inner());
        (mgr.tabs.clone(), mgr.active_tab_id.clone())
    };
    let _ = app.emit(
        "velo:tabs-updated",
        serde_json::json!({
            "tabs": tabs,
            "activeTabId": active_tab_id
        }),
    );
}

/// Queries the actual installed Microsoft Edge WebView2 Runtime version via Tauri's native helper.
pub fn detect_webview2_version() -> String {
    tauri::webview_version()
        .unwrap_or_else(|_| "Не обнаружен (установите Microsoft Edge WebView2 Runtime)".to_string())
}
