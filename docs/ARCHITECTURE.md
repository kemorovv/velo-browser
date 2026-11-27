# VELO Browser Architecture

## 1. Multi-WebView Native Architecture (No `<iframe>` Simulation)
VELO is built on **Tauri 2** (`features = ["unstable"]`) and **Microsoft Edge WebView2** on Windows x64:
- **Host Window (`main`)**: Frameless native Windows window created with `tauri::window::WindowBuilder`.
- **Trusted Chrome UI (`chrome-ui`)**: A dedicated Tauri child webview rendering the React + TypeScript interface (tab strip, address bar, bookmark bar, menus, and internal `velo://` pages). Only `chrome-ui` receives Tauri IPC capabilities (`src-tauri/capabilities/default.json`).
- **Independent Website Tabs (`tab-<uuid>`)**: Each external website tab is a real native child WebView2 instance attached via `window.add_child(WebviewBuilder::new(...), LogicalPosition, LogicalSize)`.
  - External websites never receive Tauri IPC permissions or filesystem access.
  - All tab creation commands are `async fn` to avoid the known Windows WebView2 deadlock when spawning webviews synchronously inside command handlers.
  - Switching tabs calls `hide()` on inactive webviews and `show()` + `set_position()` + `set_size()` on the active webview, preserving scroll position and DOM state.
  - Window resizes and DPI scale changes (`WindowEvent::Resized`, `WindowEvent::ScaleFactorChanged`) recalculate logical coordinates via `sync_layout`.

## 2. Private Browsing Isolation
Private tabs use:
- `WebviewBuilder::incognito(true)`
- A dedicated temporary `data_directory` (`%LOCALAPPDATA%\VELO\profile-private-<uuid>`) separate from the regular profile (`profile-default`).
- History and recently-closed-tab persistence explicitly skip private tabs.
- On application exit (`RunEvent::Exit`), `PrivacyManager::cleanup_private_profile()` deletes the temporary private profile directory.

## 3. Local SQLite Persistence
All user data (bookmarks, folders, history, recently closed tabs, settings, quick-access shortcuts, download records) is stored locally in `velo.db` using `rusqlite` (bundled SQLite) with:
- `PRAGMA journal_mode = WAL`
- `PRAGMA foreign_keys = ON`
- Versioned transactional migrations (`src-tauri/migrations/001_init.sql`)
- Startup `PRAGMA quick_check` with automatic backup (`velo.db.corrupt.<timestamp>`) and recovery if corruption is detected.
- Website passwords are never stored in `velo.db`.

## 4. Strict Privacy Policy
VELO contains **no built-in AI**, no telemetry, no analytics, no advertising, and no background network polling. Optional domain filtering uses a local file (`local-filter-list.txt`) updated only by user action.
