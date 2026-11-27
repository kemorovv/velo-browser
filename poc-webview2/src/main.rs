#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{LogicalPosition, LogicalSize, Manager, WebviewUrl, WindowEvent};
use tauri::webview::WebviewBuilder;
use tauri::window::WindowBuilder;

const TOP_BAR_HEIGHT: f64 = 48.0;

#[tauri::command]
async fn poc_navigate(app: tauri::AppHandle, url: String) -> Result<(), String> {
    let parsed = url::Url::parse(&url).map_err(|e| e.to_string())?;
    if let Some(wv) = app.get_webview("poc-content") {
        wv.navigate(parsed).map_err(|e| e.to_string())?;
    } else if let Some(win) = app.get_window("poc-main") {
        let size = win.inner_size().map_err(|e| e.to_string())?;
        let scale = win.scale_factor().unwrap_or(1.0);
        let logical = size.to_logical::<f64>(scale);
        let builder = WebviewBuilder::new("poc-content", WebviewUrl::External(parsed));
        win.add_child(
            builder,
            LogicalPosition::new(0.0, TOP_BAR_HEIGHT),
            LogicalSize::new(logical.width, (logical.height - TOP_BAR_HEIGHT).max(100.0)),
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
async fn poc_destroy(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(wv) = app.get_webview("poc-content") {
        wv.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let window = WindowBuilder::new(app, "poc-main")
                .title("VELO WebView2 Proof of Concept")
                .inner_size(1100.0, 720.0)
                .build()?;

            let _chrome = window.add_child(
                WebviewBuilder::new("poc-chrome", WebviewUrl::App("index.html".into())),
                LogicalPosition::new(0.0, 0.0),
                LogicalSize::new(1100.0, TOP_BAR_HEIGHT),
            )?;

            let initial_url = url::Url::parse("https://example.com").unwrap();
            let _content = window.add_child(
                WebviewBuilder::new("poc-content", WebviewUrl::External(initial_url)),
                LogicalPosition::new(0.0, TOP_BAR_HEIGHT),
                LogicalSize::new(1100.0, 720.0 - TOP_BAR_HEIGHT),
            )?;

            let win_clone = window.clone();
            window.on_window_event(move |event| {
                if let WindowEvent::Resized(physical) = event {
                    let scale = win_clone.scale_factor().unwrap_or(1.0);
                    let logical = physical.to_logical::<f64>(scale);
                    if let Some(chrome) = win_clone.get_webview("poc-chrome") {
                        let _ = chrome.set_size(LogicalSize::new(logical.width, TOP_BAR_HEIGHT));
                    }
                    if let Some(content) = win_clone.get_webview("poc-content") {
                        let _ = content.set_position(LogicalPosition::new(0.0, TOP_BAR_HEIGHT));
                        let _ = content.set_size(LogicalSize::new(
                            logical.width,
                            (logical.height - TOP_BAR_HEIGHT).max(1.0),
                        ));
                    }
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![poc_navigate, poc_destroy])
        .run(tauri::generate_context!())
        .expect("error running VELO WebView2 PoC");
}
