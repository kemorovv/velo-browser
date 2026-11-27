<p align="center">
  <img src="assets/branding/velo-icon.png" alt="VELO Browser Logo" width="96" height="96" />
</p>

<h1 align="center">VELO Browser</h1>

<p align="center">
  <strong>Browse at your own pace.</strong><br/>
  <em>Fast. Fluid. Focused.</em>
</p>

<p align="center">
  A lightweight, minimalist, private Windows 10/11 (x64) desktop web browser built with Rust, Tauri 2, React, TypeScript, SQLite, and Microsoft Edge WebView2.
</p>

> **Current Version:** `1.1.0` — see [CHANGELOG.md](CHANGELOG.md). Download the installer from [Releases](https://github.com/kemorovv/velo-browser/releases/latest).

## Screenshots

| New tab | Address bar suggestions |
|---|---|
| ![New tab page](docs/screenshots/01-newtab-light.png) | ![Omnibox suggestions](docs/screenshots/02-omnibox-suggestions.png) |

| Browser menu | Password manager |
|---|---|
| ![Browser menu](docs/screenshots/03-browser-menu.png) | ![Password manager](docs/screenshots/04-passwords.png) |

| Downloads | Settings |
|---|---|
| ![Downloads](docs/screenshots/05-downloads.png) | ![Settings](docs/screenshots/06-settings.png) |

Both themes ship with the same layout and the same motion — only the palette changes:

| Light | Dark |
|---|---|
| ![Light theme](docs/screenshots/01-newtab-light.png) | ![Dark theme](docs/screenshots/08-dark-newtab.png) |

## Philosophy & Privacy
- **No built-in AI:** Zero AI assistants, chatbots, API keys, or AI background services.
- **Zero telemetry or ads:** No analytics, tracking pixels, sponsored tiles, or background phone-home requests.
- **100% local storage:** Bookmarks, history, settings, downloads, and quick-access tiles live locally in SQLite (`velo.db`).
- **Local password vault:** Website passwords are encrypted with AES-256-GCM under a key derived from your master password via Argon2id. The key never touches disk.

## Features
- **Real Independent Tabs (WebView2):** Multi-webview Tauri 2 architecture — no `<iframe>` simulation. Includes tab reorder, duplicate, close, per-tab context menu, and `Ctrl+Shift+T` restore.
- **Fluid, considered motion:** a shared motion system (duration/easing tokens, transform-and-opacity-only animation) covers menus, tabs, page transitions, cards, spinners and download progress — and automatically collapses to instant when Windows reports `prefers-reduced-motion`.
- **Address Bar & Search:** Direct URL navigation, automatic HTTPS upgrade, configurable search engines (Google, Bing, DuckDuckGo, Startpage), and **ranked suggestions** from your own bookmarks, history and quick-access tiles with keyboard navigation.
- **Password Manager** (`Ctrl+Shift+P`): Argon2id + AES-256-GCM vault, master-password lock/unlock, strength meter, reveal/copy/delete, clipboard auto-clear.
- **Russian-First Minimalist UI:** Designed around the official three-color palette (Midnight `#111827`, Periwinkle `#8B9EFF`, Cloud `#F4F7FF`) with instant **Light**, **Dark**, and **System** theme switching.
- **Offline New Tab Page:** Official VELO logo & wordmark, greeting/date, customizable quick-access shortcuts, frequently visited, and recently visited sites.
- **Bookmarks Manager:** Nested folders, search, persistent bookmark bar with context menu, and Netscape HTML import/export.
- **Browsing History:** Date-grouped history, search, single-entry deletion, and period clearing (hour, day, week, month, all).
- **Real Download Manager:** Native WebView2 download events, live progress bars, custom download folder, open file, and reveal in Windows Explorer.
- **Private Browsing:** Isolated temporary WebView2 `data_directory` + `incognito(true)`, cleaned up automatically on exit.
- **18 Standard Keyboard Shortcuts:** `Ctrl+T`, `Ctrl+W`, `Ctrl+Shift+T`, `Ctrl+L`, `Ctrl+R`, `Ctrl+D`, `Ctrl+H`, `Ctrl+J`, `Ctrl+Shift+P`, `Ctrl+F`, `Ctrl+Tab`, `Ctrl+Shift+Tab`, `Alt+Left`, `Alt+Right`, `Ctrl+Plus`, `Ctrl+Minus`, `Ctrl+0`, `F11`.

## Technology Stack
- **Backend:** Rust, Tauri 2 (`unstable` multi-webview), `rusqlite` (bundled SQLite), `webview2-com`
- **Frontend:** React 18, TypeScript 5, Vite 6, CSS design tokens
- **Rendering Engine:** Microsoft Edge WebView2 Runtime
- **Installer:** Tauri NSIS Windows x64 installer (`Russian` & `English`)

## Requirements (Windows 10 / 11 x64)
- Windows 10 (1809+) or Windows 11 x64
- [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) (pre-installed on Windows 11; automatically bootstrapped by the NSIS installer if missing)
- For building from source: Rust (`rustup`), Visual Studio C++ Build Tools, Node.js 18+ LTS, Git

## Build Instructions (Windows PowerShell)
```powershell
.\scripts\check-env.ps1
.\scripts\build-windows.ps1
```
Detailed Russian instructions are available in [INSTALLATION_RU.md](INSTALLATION_RU.md) and [README_RU.md](README_RU.md).

Regenerate the screenshots with the installed build:
```powershell
.\scripts\capture-screenshots.ps1
```

## Known Limitations
- Form autofill on third-party pages is not implemented; passwords are saved and managed through VELO's own UI (`Ctrl+Shift+P`) rather than an injected content script.
- The optional local filter list blocks top-level navigations matching user-configured domains; it is not a full subresource ad-blocker.
- Download progress is exact when the server supplies `Content-Length`; otherwise VELO shows an indeterminate bar rather than a guessed percentage.

## Roadmap
- Per-site permissions UI and optional vertical tabs
- On-page password autofill via an isolated content script
- Signed installer (EV code signing) to remove the SmartScreen warning

## License
MIT — see [LICENSE](LICENSE).
