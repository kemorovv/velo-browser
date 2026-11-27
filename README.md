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

> **Current Version:** `0.1.0-dev` (Source-complete Windows release candidate; requires compilation and runtime verification on Windows 10/11 x64 — see [TESTING.md](TESTING.md) and [TODO.md](TODO.md)).

## Philosophy & Privacy
- **No built-in AI:** Zero AI assistants, chatbots, API keys, or AI background services.
- **Zero telemetry or ads:** No analytics, tracking pixels, sponsored tiles, or background phone-home requests.
- **100% local storage:** Bookmarks, history, settings, downloads, and quick-access tiles live locally in SQLite (`velo.db`).

## Features
- **Real Independent Tabs (WebView2):** Multi-webview Tauri 2 architecture — no `<iframe>` simulation. Includes tab reorder, duplicate, close, and `Ctrl+Shift+T` restore.
- **Russian-First Minimalist UI:** Designed around the official three-color palette (Midnight `#111827`, Periwinkle `#8B9EFF`, Cloud `#F4F7FF`) with instant **Light**, **Dark**, and **System** theme switching.
- **Address Bar & Search:** Direct URL navigation, automatic HTTPS upgrade, and configurable search engines (Google, Bing, DuckDuckGo, Startpage).
- **Offline New Tab Page:** Official VELO logo & wordmark, greeting/date, customizable quick-access shortcuts, frequently visited, and recently visited sites.
- **Bookmarks Manager:** Nested folders, search, persistent bookmark bar, and Netscape HTML import/export.
- **Browsing History:** Date-grouped history, search, single-entry deletion, and period clearing (hour, day, week, month, all).
- **Real Download Manager:** Native WebView2 download events, custom download folder, open file, and reveal in Windows Explorer.
- **Private Browsing:** Isolated temporary WebView2 `data_directory` + `incognito(true)`, cleaned up automatically on exit.
- **17 Standard Keyboard Shortcuts:** `Ctrl+T`, `Ctrl+W`, `Ctrl+Shift+T`, `Ctrl+L`, `Ctrl+R`, `Ctrl+D`, `Ctrl+H`, `Ctrl+J`, `Ctrl+F`, `Ctrl+Tab`, `Ctrl+Shift+Tab`, `Alt+Left`, `Alt+Right`, `Ctrl+Plus`, `Ctrl+Minus`, `Ctrl+0`, `F11`.

## Technology Stack
- **Backend:** Rust, Tauri 2 (`unstable` multi-webview), `rusqlite` (bundled SQLite), `webview2-com`
- **Frontend:** React 18, TypeScript 5, Vite 6, CSS design tokens
- **Rendering Engine:** Microsoft Edge WebView2 Runtime
- **Installer:** Tauri NSIS Windows x64 installer (`Russian` & `English`)

## Screenshots
*(Capture screenshots on Windows 10/11 x64 after running `npm run tauri:dev` and place them in `docs/screenshots/`.)*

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

## Known Limitations
- Because this repository was assembled in an offline Linux environment, Windows compilation (`cargo build` / `tauri build`), WebView2 runtime testing, and RAM/CPU benchmarks must be executed on a Windows 10/11 x64 machine before tagging `v1.0.0`.
- The optional local filter list blocks top-level navigations matching user-configured domains; it is not a full subresource ad-blocker.

## Roadmap
- Run Windows x64 compilation, manual QA checklist, and `scripts/benchmark-velo.ps1`
- Tag and publish `v1.0.0` with signed NSIS installer on GitHub Releases
- Add optional vertical tabs and per-site permissions UI

## License
MIT — see [LICENSE](LICENSE).
