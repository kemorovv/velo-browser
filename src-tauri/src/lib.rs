pub mod bookmarks;
pub mod browser;
pub mod commands;
pub mod database;
pub mod downloads;
pub mod history;
pub mod menu;
pub mod navigation;
pub mod privacy;
pub mod profile_bundle;
pub mod settings;
pub mod suggestions;
pub mod tabs;
pub mod updates;
pub mod vault;

use browser::{AppState, CHROME_WEBVIEW_LABEL, MAIN_WINDOW_LABEL};
use tauri::webview::WebviewBuilder;
use tauri::window::WindowBuilder;
use tauri::{LogicalPosition, LogicalSize, Manager, RunEvent, WebviewUrl, WindowEvent};

fn native_background_color(theme: &str) -> tauri::webview::Color {
    match theme {
        "black" => tauri::webview::Color(0, 0, 0, 255),
        "cream" => tauri::webview::Color(243, 235, 221, 255),
        "light" => tauri::webview::Color(244, 247, 255, 255),
        _ => tauri::webview::Color(17, 24, 39, 255),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    env_logger::Builder::from_env(env_logger::Env::default().default_filter_or("info")).init();

    let app = tauri::Builder::default()
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| dirs::data_local_dir().unwrap_or_default().join("VELO"));

            let state = AppState::new(app_data_dir)
                .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?;

            // Create initial tab according to startup settings
            {
                let s = state.settings.lock().unwrap_or_else(|e| e.into_inner());
                let initial_url = if s.startup_behavior == "homepage" && !s.homepage.trim().is_empty() {
                    s.homepage.clone()
                } else {
                    "velo://newtab".to_string()
                };
                let mut mgr = state.tabs.lock().unwrap_or_else(|e| e.into_inner());
                mgr.create_tab_entry(initial_url, false);
            }

            let theme_for_bg = state
                .settings
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .theme
                .clone();
            let native_bg = native_background_color(&theme_for_bg);
            app.manage(state);

            // Create frameless main window hosting `chrome-ui` and independent WebView2 tabs
            let window = WindowBuilder::new(app, MAIN_WINDOW_LABEL)
                .title("VELO")
                .inner_size(1280.0, 820.0)
                .min_inner_size(760.0, 520.0)
                .decorations(false)
                .resizable(true)
                .center()
                .background_color(native_bg)
                .build()?;

            let _chrome = window.add_child(
                WebviewBuilder::new(CHROME_WEBVIEW_LABEL, WebviewUrl::App("index.html".into())),
                LogicalPosition::new(0.0, 0.0),
                LogicalSize::new(1280.0, 820.0),
            )?;

            let handle_for_resize = app.handle().clone();
            window.on_window_event(move |event| {
                if matches!(event, WindowEvent::Resized(_) | WindowEvent::ScaleFactorChanged { .. }) {
                    browser::sync_layout(&handle_for_resize);
                }
            });

            // Dedicated always-on-top menu window so dropdowns can float above
            // the native site webview instead of being covered by it.
            menu::create(app.handle(), native_background_color(&theme_for_bg))?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_tabs_state,
            commands::create_tab,
            commands::navigate_tab,
            commands::switch_tab,
            commands::close_tab,
            commands::duplicate_tab,
            commands::reorder_tabs,
            commands::restore_closed_tab,
            commands::tab_go_back,
            commands::tab_go_forward,
            commands::tab_reload,
            commands::tab_set_zoom,
            commands::tab_find_in_page,
            commands::set_chrome_height,
            commands::get_bookmarks,
            commands::add_bookmark,
            commands::update_bookmark,
            commands::delete_bookmark,
            commands::create_bookmark_folder,
            commands::rename_bookmark_folder,
            commands::delete_bookmark_folder,
            commands::search_bookmarks,
            commands::export_bookmarks_html,
            commands::import_bookmarks_html,
            commands::get_history,
            commands::get_frequently_visited,
            commands::delete_history_entry,
            commands::clear_history,
            commands::get_quick_access,
            commands::save_quick_access,
            commands::delete_quick_access,
            commands::reorder_quick_access,
            commands::get_downloads,
            commands::remove_download,
            commands::cancel_download,
            commands::clear_downloads,
            commands::open_download_file,
            commands::open_download_folder,
            commands::get_settings,
            commands::update_settings,
            commands::reset_settings,
            commands::vault_status,
            commands::vault_create,
            commands::vault_unlock,
            commands::vault_lock,
            commands::list_credentials,
            commands::save_credential,
            commands::reveal_credential,
            commands::delete_credential,
            commands::export_vault,
            commands::get_suggestions,
            commands::get_favicons,
            commands::cache_favicon,
            commands::export_profile_bundle,
            commands::import_profile_bundle,
            commands::check_for_updates,
            commands::install_update,
            commands::get_site_diagnostics,
            commands::show_menu,
            commands::hide_menu,
            commands::menu_select,
            commands::get_runtime_info,
        ])
        .build(tauri::generate_context!())
        .expect("Failed to build VELO Browser application");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            if let Some(state) = app_handle.try_state::<AppState>() {
                if let Ok(priv_mgr) = state.privacy.lock() {
                    priv_mgr.cleanup_private_profile();
                }
            }
        }
    });
}
