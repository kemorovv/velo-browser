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
All user data (bookmarks, folders, history, recently closed tabs, settings, quick-access shortcuts, download records, encrypted credentials, favicon cache) is stored locally in `velo.db` using `rusqlite` (bundled SQLite) with:
- `PRAGMA journal_mode = WAL`
- `PRAGMA foreign_keys = ON`
- Versioned transactional migrations, applied from an ordered `(version, sql)` list in `src-tauri/src/database/mod.rs`:
  - `001_init.sql` — core schema (bookmarks, history, settings, downloads, quick access).
  - `002_v1_1.sql` — password vault, favicon cache, form drafts, omnibox indexes.
  Migrations are append-only: released entries are never edited, so upgraded
  profiles stay identical to freshly created ones.
- Startup `PRAGMA quick_check` with automatic backup (`velo.db.corrupt.<timestamp>`) and recovery if corruption is detected.

## 3a. Password Vault (`src-tauri/src/vault/mod.rs`)
The vault is deliberately independent of the SQLite connection's trust boundary:

- A master password derives a 32-byte key with **Argon2id** (m = 64 MiB, t = 3, p = 1), so brute-forcing the file requires the same memory hardness as the key derivation itself.
- Each password is encrypted with **AES-256-GCM** under a fresh 12-byte random nonce; GCM's tag also authenticates the ciphertext, so tampering is detected on decrypt.
- The derived key exists only in `VaultState` inside `AppState`. It is zeroised on lock, on drop, and on process exit — it is never written to disk or logged.
- `credential_vault` stores the KDF salt, parameters and a small verifier ciphertext. Successfully decrypting the verifier proves the master password; no password hash is ever stored.
- Failed unlock attempts are throttled with an escalating in-process delay.
- Unlock and creation commands are `async` because Argon2id takes ~100–200 ms and would otherwise block the WebView2 IPC thread.
- Private tabs never write credentials, and listing endpoints return only `(origin, username)` — the plaintext password requires an explicit `reveal_credential` call while unlocked.

## 3b. Omnibox Suggestions (`src-tauri/src/suggestions/mod.rs`)
Suggestions come exclusively from local tables — no remote autocomplete service, consistent with the no-telemetry policy:
- Quick access, bookmarks and history are matched with `LIKE` patterns whose `%`/`_`/`\` are escaped, so user input cannot inject wildcards.
- History is aggregated per URL (`SUM(visit_count)`, `MAX(visited_at)`) so a frequently visited page appears once.
- Ranking: host/title prefix first, then substring; ties break on visit count and recency.
- A synthetic "search for…" row is appended unless the input already parses as a URL, in which case a direct "open…" row is offered instead.
- The frontend debounces input by 90 ms and discards stale responses with a generation counter.

## 3c. Motion System (`src/styles/tokens.css`, `src/components/ui/`)
- Shared `--velo-dur-*` durations and `--velo-ease-*` curves; every animation uses `transform`/`opacity` only, so nothing triggers layout.
- `prefers-reduced-motion: reduce` collapses all durations to 1 ms while preserving state changes.
- `Popover` renders through a portal with a measured anchor rect, flips at the viewport edge, and closes on Escape, outside pointer-down, window blur or resize. It implements `role="menu"` with roving focus.
- `Toast` uses an `aria-live="polite"` stack with enter/exit animations.
- Long lists are staggered with a hard cap of six steps so they never feel slow.

## 4. Strict Privacy Policy
VELO contains **no built-in AI**, no telemetry, no analytics, no advertising, and no background network polling. Optional domain filtering uses a local file (`local-filter-list.txt`) updated only by user action. Favicons are fetched from the site being visited and cached locally; no favicon service is contacted.
