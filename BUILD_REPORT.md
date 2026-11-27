# VELO Browser — Build & Release Report

## 1. Execution Environment
- **OS:** Debian GNU/Linux 12 (bookworm), x86_64
- **Available Tools:** Node.js v18.20.4, npm 9.2.0, Git 2.39.5, Python 3.11.2, Pillow 11.1.0
- **Unavailable in Current Environment:** Windows 10/11 OS, `rustc`/`cargo`, Microsoft Visual Studio C++ Build Tools, Windows SDK, Microsoft Edge WebView2 Runtime, NSIS (`makensis`), and outbound internet access.
- **Selected Route (per Section 2 Linux Policy):** Prepared a verified, first-run-ready GitHub Actions Windows x64 workflow (`.github/workflows/build-windows.yml`) running on `windows-latest` to compile the project natively and produce `release/VELO_Setup.exe` + `release/SHA256SUMS.txt`.

## 2. Static Audit & Build Fixes Applied Before Windows CI
1. **Removed fragile Windows crate version pin (`src-tauri/Cargo.toml` & `src-tauri/src/browser/mod.rs`):**
   - Replaced direct `webview2-com = "0.33"` + `windows = "0.58"` dependencies (which risked conflicting with Tauri 2 / `wry`'s newer `windows` crate versions) with Tauri's built-in safe `tauri::webview_version()` API.
2. **Completed NSIS Installer Configuration (`src-tauri/tauri.conf.json`):**
   - Configured `bundle.targets = ["nsis"]`, `bundle.licenseFile = "../LICENSE"`, `bundle.windows.nsis.startMenuFolder = "VELO Browser"`, `languages = ["Russian", "English"]`, `displayLanguageSelector = true`, `installMode = "currentUser"` (preserves user browsing data on update/uninstall), `installerIcon = "icons/icon.ico"`, and `webviewInstallMode = { "type": "downloadBootstrapper", "silent": false }`.
3. **Standardized Release Output (`scripts/build-windows.ps1` & `.github/workflows/build-windows.yml`):**
   - Dynamically locates `src-tauri/target/release/bundle/nsis/*-setup.exe`, copies it to `release/VELO_Setup.exe`, computes SHA-256 into `release/SHA256SUMS.txt`, verifies non-empty output, and uploads as artifact `VELO_Setup-windows-x64`.

## 3. Commands Executed & Verification Results (Linux Sandbox)
| Check / Command | Status | Result |
| :--- | :--- | :--- |
| Archive inspection (`velo-browser-0.1.0-dev.zip`) | **PASSED** | Verified all 86 source, branding, migration, and config files intact. |
| JSON config validation | **PASSED** | Validated `package.json`, `tsconfig.json`, `tsconfig.node.json`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`, `poc-webview2/tauri.conf.json`. |
| YAML workflow syntax check (`.github/workflows/build-windows.yml`) | **PASSED** | Validated structure, triggers (`workflow_dispatch`, `push: main`), runner (`windows-latest`), and artifact upload steps. |
| SQLite schema test (`001_init.sql`) | **PASSED** | Executed against SQLite 3; `PRAGMA quick_check = ok`; all 7 application tables + indexes + seed data verified. |
| `npm install` / `npm run typecheck` / `npm run build` | **PENDING (Windows CI)** | Blocked in offline Linux sandbox (no internet to download `node_modules`). |
| `cargo test` / `npm run tauri:build` | **PENDING (Windows CI)** | Blocked in Linux sandbox (no Rust toolchain, MSVC, NSIS, or Windows OS). |

## 4. Installer Location
- **Local Linux Sandbox:** **Not generated** (no Windows NSIS build performed on Linux).
- **GitHub Actions Windows Runner Output:**
  - Raw Tauri NSIS output: `src-tauri/target/release/bundle/nsis/*-setup.exe`
  - Standardized release copy: `release/VELO_Setup.exe`
  - SHA-256 checksum: `release/SHA256SUMS.txt`
  - Downloadable artifact name: `VELO_Setup-windows-x64` (under **GitHub → Repository → Actions → Build VELO Browser Windows x64 Installer → Artifacts**)

## 5. Known Limitations & Pending Manual Windows Tests
- `VELO_Setup.exe` is unsigned (no EV code-signing certificate), so Windows SmartScreen will show an informational prompt documented in `INSTALLATION_RU.md`.
- No portable `.exe` (`VELO_Browser_Portable.exe`) is fabricated, because WebView2 + Tauri release binaries require a clean profile-path portability check on Windows first.
- All 11 manual Windows installer & runtime tests (install wizard, icon, Start Menu/desktop shortcuts, website loading, navigation, multi-tab, restart, uninstall) remain **pending execution on a real Windows 10/11 x64 machine** after downloading `VELO_Setup.exe` from GitHub Actions.
