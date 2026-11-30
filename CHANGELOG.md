# Changelog

All notable changes to VELO Browser follow [Semantic Versioning](https://semver.org/).

## [1.3.0] - 2026-12-01

### Changed
- **Dropdown menus now float above the page, like Edge.** Previously the menu was
  drawn inside the chrome webview, which a native site webview always covers; the
  1.2.2 workaround reserved space in the layout, which pushed the page down and
  left an empty strip. Menus are now rendered in a dedicated frameless,
  always-on-top window sized exactly to the panel (`src-tauri/src/menu.rs`,
  `src/menu/MenuSurface.tsx`). The page underneath no longer moves or reflows.
- Menu window is positioned in screen coordinates, clamped to the monitor work
  area, and closed on focus loss, Escape, or row selection.
- Removed the chrome-height reservation introduced in 1.2.2, since menus no
  longer live inside the chrome webview.

### Added
- Menu rows support separators, disabled state, danger styling, shortcut hints,
  keyboard navigation (arrows/Enter/Escape) and theme matching for all five themes.
- Rust unit tests for panel height calculation.
- `scripts/test-overlay-menu.ps1`: a live check that opens the menu on a real page
  and captures frames before/during/after, so the overlay can be verified against
  an installed build rather than by inspection.

### Verified
- On a controlled test page the coloured page bands stayed at rows 84–820 in all
  three states (before / menu open / after close), proving the page does not move.
- The pixel behind the menu was page background before opening and menu surface
  while open, then page background again after closing.
- Same check on google.com: the menu centre pixel changed from the page colour to
  the menu surface while open.

## [1.2.2] - 2026-11-28

### Fixed
- The browser menu was clipped by the website on external pages: the menu lives in
  `chrome-ui`, while the site is a separate native child WebView2 that painted over
  anything below the toolbar. Opening the menu now reserves its height in the native
  layout, so the menu stays visible and clickable on any site. The reservation is
  capped by the window height and released on close.
- `set_chrome_height` no longer clamps at 260 px, which previously cut the menu short.

### Changed
- Added fast press feedback (60–90 ms transform) for toolbar buttons, menu items,
  suggestions, bookmark chips and window controls. Durations stay short so the UI
  reads crisper rather than slower, and the effect is disabled under
  `prefers-reduced-motion`.

## [1.2.1] - 2026-11-28

### Fixed
- Tab and bookmark context menus anchor below their element (`bottom-start`) instead
  of treating the element rectangle as a cursor point, which had pushed the menu over
  the tab or past the top edge.
- Aligned `@tauri-apps/api` and `@tauri-apps/cli` with the Rust Tauri minor version so
  the NSIS build no longer fails the version-mismatch check.

## [1.2.0] - 2026-11-28

### Added
- Cream and true-black OLED themes, persisted through the existing settings store and applied to native/WebView2 backgrounds.
- Password-protected offline profile bundles (Argon2id + AES-256-GCM) with settings, bookmarks, history, quick access, encrypted credential records, site preferences, and profile name.
- `site_preferences` and `profile_metadata` tables for per-origin privacy/cookie policy and local profile metadata.
- Settings UI to export the encrypted profile bundle and merge-import a bundle.

### Changed
- Tab context menus anchor to the tab rectangle instead of the raw pointer, avoiding the top-edge flip seen in the previous release.
- Popovers account for `visualViewport`, reposition on scroll/resize, stay within screen bounds, and scroll internally when the window is short.
- Popovers no longer close on incidental window blur; they close when the document becomes hidden, on Escape, outside click, or selection.
- Regular browser windows retain the same WebView2 data directory for persistent cookies and local storage. Private profiles remain isolated.

### Fixed
- Validate encrypted profile bundle KDF parameters and payload size before decrypting, preventing hostile bundles from requesting unbounded resources.
- Profile import uses a SQLite transaction and preserves encrypted credential ciphertext; it never exports plaintext website passwords.

### Limitations
- Automatic password field detection/injection is still opt-in work in progress; credentials remain accessible through the VELO vault UI until explicit per-origin fill is completed.
- Pinterest reachability depends on the user's network and regional access. VELO does not silently bypass provider or regional restrictions; 1.2 retains regular WebView2 cookies and avoids making claims of network circumvention.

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
- Bookmark HTML import/export string literals compile and produce valid Netscape format.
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
