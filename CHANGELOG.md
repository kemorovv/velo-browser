# Changelog

All notable changes to VELO Browser follow [Semantic Versioning](https://semver.org/).

## [1.1.0] - 2026-11-28

The "fluid" release: smoother motion throughout the interface, menus that
actually work, a local password vault, and site suggestions in the address bar.

### Added
- **Password manager** (`velo://passwords`, `Ctrl+Shift+P`). A master password
  derives a 256-bit key with Argon2id (64 MiB, t=3, p=1); every saved password is
  encrypted with AES-256-GCM under a fresh random nonce. The derived key lives
  only in memory and is zeroised on lock and exit. Includes create / unlock /
  lock flows, a local-only strength meter, reveal, copy (clipboard auto-clears
  after 30 seconds), delete, and an encrypted export envelope.
- **Address-bar suggestions** ranked from quick access, bookmarks and
  visit-count-aggregated history, plus a synthetic "search for…" row. Debounced
  (90 ms) with stale-response rejection, arrow-key navigation and match
  highlighting. The same component powers the new-tab search box.
- **Favicon cache** (`favicons` table) so tab icons render instantly and offline.
- **Page-load progress bar**, animated refresh icon, and a pulsing indicator on
  the downloads button while a transfer is running.
- **Toasts** for confirmations and errors, announced via `aria-live`.
- **Context menus** for tabs (duplicate, reload, new tab to the right, close
  others, close) and bookmarks (open, copy address, delete).
- Browser menu items for private tab, restore closed tab, close-other-tabs,
  bookmarks, history, downloads, passwords, zoom in/out/reset, bookmark-bar
  toggle and settings.

### Changed
- Motion is now a first-class part of the design system: shared duration and
  easing tokens, transform/opacity-only animations, and full
  `prefers-reduced-motion` support. Popovers, tabs, pages, cards, spinners and
  download rows all animate on the same scale.
- The migration runner is generic over an ordered migration list, so schema
  upgrades (v2) apply cleanly to existing profiles rather than only fresh
  databases.
- Keyboard shortcuts now subscribe once instead of re-binding every render.
- Downloads show real received/total sizes once known, and fall back to an
  honest indeterminate indicator when the server sends no `Content-Length`.
- Version bumped to `1.1.0`; Windows installer continues to be built by CI.

### Fixed
- The browser menu no longer closes on any incidental mouse movement; it closes
  on Escape, outside click, window blur, or item selection.
- Chrome-height synchronisation no longer risks a resize feedback loop (sub-pixel
  changes are ignored).
- WebView2 now receives VELO's native background color, and tab layout switches
  show the incoming WebView before resizing the chrome, preventing a white flash.
- Cursor-anchored context menus measure their unscaled layout box, remeasure after
  layout changes, and flip/pin to the viewport so the menu button is never lost
  above the top edge.
- Bookmark HTML import/export string literals (broken since 0.1.0) compile and
  producible valid Netscape format.
- Removed the `USERNAME` placeholder in the About panel.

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
