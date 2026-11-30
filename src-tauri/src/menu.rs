//! Overlay menu window.
//!
//! The browser UI lives in the `chrome-ui` webview, but every website tab is a
//! separate native child WebView2. Child webviews are opaque and stack in
//! creation order, so a dropdown rendered inside `chrome-ui` can never paint
//! over the page — the site simply covers it.
//!
//! The fix is the same one native Windows menus use: render the menu in its own
//! frameless, always-on-top window sized exactly to the menu panel. It floats
//! above the main window, the page underneath never moves, and no transparency
//! tricks are required.

use crate::browser::{AppState, CHROME_WEBVIEW_LABEL, MAIN_WINDOW_LABEL};
use serde::{Deserialize, Serialize};
use tauri::webview::WebviewBuilder;
use tauri::window::WindowBuilder;
use tauri::{AppHandle, Emitter, EventTarget, LogicalPosition, LogicalSize, Manager, PhysicalPosition, WebviewUrl, WindowEvent};

pub const MENU_WINDOW_LABEL: &str = "velo-menu";
pub const MENU_WEBVIEW_LABEL: &str = "menu-ui";

/// Panel metrics. Kept in one place so the window is sized exactly to the rows
/// it draws — an oversized window would show an opaque empty strip.
const ITEM_HEIGHT: f64 = 33.0;
const SEPARATOR_HEIGHT: f64 = 9.0;
const VERTICAL_PADDING: f64 = 12.0;
const MIN_WIDTH: f64 = 200.0;
const MAX_WIDTH: f64 = 420.0;
const SCREEN_MARGIN: f64 = 8.0;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MenuEntry {
    pub id: String,
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub hint: Option<String>,
    /// Icon key understood by the frontend registry (e.g. "settings").
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(default)]
    pub danger: bool,
    #[serde(default)]
    pub disabled: bool,
    #[serde(default)]
    pub separator: bool,
}

pub fn panel_height(entries: &[MenuEntry]) -> f64 {
    let rows: f64 = entries
        .iter()
        .map(|e| if e.separator { SEPARATOR_HEIGHT } else { ITEM_HEIGHT })
        .sum();
    (rows + VERTICAL_PADDING).max(ITEM_HEIGHT + VERTICAL_PADDING)
}

/// Creates the hidden menu window once at startup. Reusing a single window keeps
/// opening a menu instant instead of paying WebView2 startup on every click.
pub fn create(app: &AppHandle, background: tauri::webview::Color) -> tauri::Result<()> {
    let window = WindowBuilder::new(app, MENU_WINDOW_LABEL)
        .title("VELO")
        .inner_size(MIN_WIDTH, 40.0)
        .decorations(false)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .closable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .shadow(false)
        .visible(false)
        .focused(false)
        .background_color(background)
        .build()?;

    window.add_child(
        WebviewBuilder::new(MENU_WEBVIEW_LABEL, WebviewUrl::App("index.html#menu".into()))
            .background_color(background),
        LogicalPosition::new(0.0, 0.0),
        LogicalSize::new(MIN_WIDTH, 40.0),
    )?;

    let handle = app.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::Focused(false) = event {
            // Ignore the focus loss that can arrive while the window is still
            // being shown; without this the menu can close on open.
            let settling = handle
                .try_state::<AppState>()
                .and_then(|st| st.menu_shown_at.lock().ok().and_then(|g| *g))
                .map(|at| at.elapsed().as_millis() < 300)
                .unwrap_or(false);
            if !settling {
                hide(&handle);
            }
        }
    });

    Ok(())
}

pub fn hide(app: &AppHandle) {
    if let Some(window) = app.get_window(MENU_WINDOW_LABEL) {
        let _ = window.hide();
    }
}

pub fn show(
    app: &AppHandle,
    request_id: String,
    x: f64,
    y: f64,
    width: f64,
    entries: Vec<MenuEntry>,
) -> Result<(), String> {
    let window = app
        .get_window(MENU_WINDOW_LABEL)
        .ok_or_else(|| "Окно меню не инициализировано.".to_string())?;
    let main = app
        .get_window(MAIN_WINDOW_LABEL)
        .ok_or_else(|| "Главное окно VELO не найдено.".to_string())?;

    let scale = main.scale_factor().map_err(|e| e.to_string())?;
    let origin = main.outer_position().map_err(|e| e.to_string())?;
    let width = width.clamp(MIN_WIDTH, MAX_WIDTH);
    let height = panel_height(&entries);

    // Anchor to the requested client point, then keep the panel inside the
    // monitor work area so it is never clipped by a screen edge.
    let mut px = origin.x as f64 + x * scale;
    let mut py = origin.y as f64 + y * scale;

    if let Ok(Some(monitor)) = main.current_monitor() {
        let m_pos = monitor.position();
        let m_size = monitor.size();
        let max_x = m_pos.x as f64 + m_size.width as f64 - width * scale - SCREEN_MARGIN * scale;
        let max_y = m_pos.y as f64 + m_size.height as f64 - height * scale - SCREEN_MARGIN * scale;
        px = px.min(max_x).max(m_pos.x as f64 + SCREEN_MARGIN * scale);
        py = py.min(max_y).max(m_pos.y as f64 + SCREEN_MARGIN * scale);
    }

    window
        .set_position(PhysicalPosition::new(px.round() as i32, py.round() as i32))
        .map_err(|e| e.to_string())?;
    window
        .set_size(LogicalSize::new(width, height))
        .map_err(|e| e.to_string())?;

    if let Some(webview) = app.get_webview(MENU_WEBVIEW_LABEL) {
        let _ = webview.set_position(LogicalPosition::new(0.0, 0.0));
        let _ = webview.set_size(LogicalSize::new(width, height));
    }

    let theme = app
        .try_state::<AppState>()
        .and_then(|st| st.settings.lock().ok().map(|s| s.theme.clone()))
        .unwrap_or_else(|| "system".to_string());

    if let Some(st) = app.try_state::<AppState>() {
        if let Ok(mut request) = st.menu_request.lock() {
            *request = Some(request_id.clone());
        }
        if let Ok(mut at) = st.menu_shown_at.lock() {
            *at = Some(std::time::Instant::now());
        }
    }

    let _ = app.emit_to(
        EventTarget::webview(MENU_WEBVIEW_LABEL),
        "velo:menu-payload",
        serde_json::json!({
            "requestId": request_id,
            "entries": entries,
            "theme": theme,
            "width": width,
            "height": height,
        }),
    );

    window.show().map_err(|e| e.to_string())?;
    if let Some(webview) = app.get_webview(MENU_WEBVIEW_LABEL) {
        let _ = webview.set_focus();
    }
    let _ = window.set_focus();
    Ok(())
}

/// Called by the menu surface when a row is clicked. Closes the panel and hands
/// the choice back to the chrome UI, which owns the actual command logic.
pub fn select(app: &AppHandle, entry_id: &str) {
    let request = app
        .try_state::<AppState>()
        .and_then(|st| st.menu_request.lock().ok().and_then(|mut g| g.take()));
    hide(app);
    if let Some(request_id) = request {
        let _ = app.emit_to(
            EventTarget::webview(CHROME_WEBVIEW_LABEL),
            "velo:menu-select",
            serde_json::json!({ "requestId": request_id, "entryId": entry_id }),
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry(id: &str) -> MenuEntry {
        MenuEntry {
            id: id.to_string(),
            label: id.to_string(),
            hint: None,
            icon: None,
            danger: false,
            disabled: false,
            separator: false,
        }
    }

    fn separator() -> MenuEntry {
        MenuEntry {
            id: "sep".to_string(),
            label: String::new(),
            hint: None,
            icon: None,
            danger: false,
            disabled: false,
            separator: true,
        }
    }

    #[test]
    fn height_counts_rows_and_separators() {
        let items = vec![entry("a"), entry("b"), separator(), entry("c")];
        let expected = VERTICAL_PADDING + ITEM_HEIGHT * 3.0 + SEPARATOR_HEIGHT;
        assert!((panel_height(&items) - expected).abs() < 0.001);
    }

    #[test]
    fn empty_menu_still_has_a_row_height() {
        assert!((panel_height(&[]) - (ITEM_HEIGHT + VERTICAL_PADDING)).abs() < 0.001);
    }
}
