# Changelog

All notable changes to VELO Browser follow [Semantic Versioning](https://semver.org/).

## [0.1.0-dev] - 2026-11-27
### Added
- Official VELO branding assets derived from the approved logo (`assets/branding/`, `src-tauri/icons/`, `public/`).
- Standalone Phase 2 WebView2 Proof of Concept (`poc-webview2/`).
- Modular Rust + Tauri 2 (`unstable` multi-webview) backend with SQLite persistence and WAL/corruption recovery.
- Real independent WebView2 child tabs, isolated private browsing profiles, real WebView2 download tracking, bookmarks (with HTML import/export), date-grouped history, local domain filter, and 6-section settings.
- Russian-language React + TypeScript interface with official Midnight/Periwinkle/Cloud palette and Light/Dark/System themes.
- 17 standard keyboard shortcuts and original VELO Russian error page.
- Windows PowerShell environment check, NSIS build script, and process-tree benchmark harness.
- Complete English and Russian documentation (`README.md`, `README_RU.md`, `INSTALLATION_RU.md`, `TESTING.md`, `PERFORMANCE.md`, `docs/ARCHITECTURE.md`).
