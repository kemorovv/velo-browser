# VELO Browser — Persistent Development Tracker

## Completed
- [x] Phase 1: Environment inspection completed and missing sandbox dependencies documented.
- [x] Phase 2 (Code): Standalone WebView2 Proof of Concept (`poc-webview2/`) authored.
- [x] Phase 3: Official logo preserved; Windows `.ico`, Tauri icon set, favicon, splash asset, and wordmark generated. Light/Dark/System themes and Russian UI implemented.
- [x] Phase 4: Core Rust/Tauri 2 multi-webview engine, address bar, URL/search resolution, independent tabs, bookmarks (with HTML import/export), history, and recently closed tabs implemented.
- [x] Phase 5: Real WebView2 downloads, isolated private browsing (`data_directory` + `incognito`), 17 keyboard shortcuts, local domain filter, and 6-section persistent settings implemented.
- [x] Phase 9: Complete documentation (`README.md`, `README_RU.md`, `INSTALLATION_RU.md`, `TESTING.md`, `PERFORMANCE.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `docs/ARCHITECTURE.md`).
- [x] Phase 10: Local Git repository initialized cleanly and packaged for GitHub publication.

## Pending (Requires Windows 10/11 x64 Build Machine)
- [ ] Run `.\scripts\check-env.ps1` on Windows 10/11 x64.
- [ ] Compile and test `poc-webview2` (`cd poc-webview2 && cargo run`).
- [ ] Run `npm install && npm run typecheck && cd src-tauri && cargo test`.
- [ ] Execute manual QA checklist in `TESTING.md` on Windows x64.
- [ ] Run `.\scripts\benchmark-velo.ps1` and populate real numbers in `PERFORMANCE.md`.
- [ ] Build final NSIS installer via `.\scripts\build-windows.ps1` and test installation/uninstallation in a clean Windows environment.
- [ ] Bump version from `0.1.0-dev` to `1.0.0` once all Windows tests pass and publish GitHub Release.
