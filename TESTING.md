# VELO Browser — Testing & Quality Assurance Report

## Environment Summary
- **Assembly Environment:** Debian GNU/Linux 12 (x86_64), Node.js v18.20.4, Python 3.11.2, Git 2.39.5.
- **Unavailable in Assembly Sandbox:** Windows 10/11 OS, `rustc`/`cargo`, MSVC C++ Build Tools, Microsoft Edge WebView2 Runtime, NSIS, and outbound internet access.
- **Policy:** Per strict QA honesty rules, no Windows runtime tests or benchmarks are fabricated or marked passed without real execution.

## Automated Checks Executed in Sandbox
| Check | Result | Details |
| :--- | :--- | :--- |
| Official Logo Preservation & Asset Generation | **PASSED** | `velo-logo-original.png` preserved verbatim; transparent `velo-icon.png`, multi-size `velo-icon.ico` (16–256px), `favicon.ico`, and Tauri Windows icons generated and visually inspected. |
| JSON Configuration Validation | **PASSED** | `package.json`, `tsconfig.json`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`, and `poc-webview2/tauri.conf.json` parsed cleanly with zero syntax errors. |
| SQLite Schema & Migration Test (`001_init.sql`) | **PASSED** | Executed against SQLite 3 with `PRAGMA foreign_keys = ON` and `PRAGMA quick_check`; verified all 7 tables, indexes, and default Russian seed rows. |
| Privacy & Anti-AI Audit | **PASSED** | Verified zero references to AI SDKs, Gemini API, analytics, telemetry, or hardcoded credentials across all source files. |

## Windows 10/11 x64 Manual & Automated Tests (Pending Execution on Windows)
Execute `scripts\build-windows.ps1` and verify each item before tagging `v1.0.0`:
- [ ] Phase 2 PoC (`poc-webview2`) compiles, loads `example.com`, navigates to `rust-lang.org`, resizes, and destroys WebView2 cleanly
- [ ] `cargo test` passes (`navigation::tests` + backend modules)
- [ ] `npm run typecheck` and `npm run build` pass with zero TypeScript errors
- [ ] Application launches with VELO icon in title bar and Windows taskbar
- [ ] Light, Dark, and System themes switch instantly without restart
- [ ] External websites render in real child WebView2 instances (no iframes)
- [ ] Address bar URL navigation, HTTPS upgrade, and Google/Bing/DuckDuckGo/Startpage search work
- [ ] Back, Forward, Reload, Zoom (`Ctrl+Plus`/`Ctrl+Minus`/`Ctrl+0`), Find (`Ctrl+F`), Fullscreen (`F11`) work
- [ ] Multiple independent tabs open, switch (preserving scroll), reorder, duplicate, close, and restore (`Ctrl+Shift+T`)
- [ ] Bookmarks CRUD, folders, and HTML import/export persist across restarts
- [ ] History search, date grouping, single delete, and period clear work; private tabs never appear in history
- [ ] Real downloads save to configured folder, open file, and reveal in Explorer
- [ ] Private browsing uses isolated temp `data_directory` and cleans up on exit
- [ ] NSIS installer installs, creates shortcuts, and uninstalls cleanly

## Known Limitations
1. Compilation and runtime QA require a Windows 10/11 x64 host with Rust + MSVC + WebView2 Runtime.
2. Performance benchmarks in `PERFORMANCE.md` are intentionally blank until measured on Windows via `scripts\benchmark-velo.ps1`.
