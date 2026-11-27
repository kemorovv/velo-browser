# VELO Browser — Performance Testing Report

> **Note:** No synthetic or invented benchmark numbers are included. Run `scripts\benchmark-velo.ps1` on a Windows 10/11 x64 machine with the release build (`src-tauri\target\release\velo-browser.exe`) and record the observed measurements below.

## Test Conditions (To Be Filled on Windows Host)
- **OS:** Windows 10/11 x64 (Build ___)
- **CPU / RAM:** ___
- **Display Scaling:** ___% (e.g., 100%, 125%, 150%)
- **WebView2 Runtime Version:** ___
- **VELO Build:** Release (`lto = true`, `opt-level = "s"`, `strip = true`)

## Measurement Table
| Scenario | VELO Main Process RAM (MB) | WebView2 Process Tree RAM (MB) | Combined RAM (MB) | Idle CPU (%) | Notes |
| :--- | :---: | :---: | :---: | :---: | :--- |
| Cold Startup Time | — | — | — | — | Measure in ms |
| Idle (1 New Tab) | — | — | — | — | |
| 5 External Tabs | — | — | — | — | |
| 10 External Tabs | — | — | — | — | |
| Tab Switch Latency | — | — | — | — | Measure in ms |
| 30-Min Stability Check | — | — | — | — | Check for leaks |

## Implemented Performance Optimizations
- Native Rust backend compiled with LTO and size optimization (`opt-level = "s"`).
- SQLite configured with `WAL` mode, `synchronous = NORMAL`, and indexed lookups.
- Zero background polling timers, zero AI daemons, zero telemetry workers.
- Minimal React dependencies (`react`, `react-dom`, `lucide-react`, `@tauri-apps/api`).
- Inactive tab webviews hidden rather than recreated; closed webviews explicitly closed to free WebView2 resources.
