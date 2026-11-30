import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type {
  Bookmark,
  BookmarkFolder,
  BookmarkTree,
  BrowserSettings,
  CredentialSummary,
  DownloadItem,
  HistoryEntry,
  QuickAccessItem,
  RuntimeInfo,
  Suggestion,
  TabInfo,
  TabsSnapshot,
  VaultStatus,
} from "../types/browser";

export const api = {
  // Tabs & navigation
  getTabsState: () => invoke<TabsSnapshot>("get_tabs_state"),
  createTab: (url?: string, isPrivate?: boolean) =>
    invoke<TabInfo>("create_tab", { url: url ?? null, isPrivate: isPrivate ?? false }),
  navigateTab: (tabId: string, input: string) =>
    invoke<TabInfo>("navigate_tab", { tabId, input }),
  switchTab: (tabId: string) => invoke<void>("switch_tab", { tabId }),
  closeTab: (tabId: string) => invoke<void>("close_tab", { tabId }),
  duplicateTab: (tabId: string) => invoke<TabInfo>("duplicate_tab", { tabId }),
  reorderTabs: (fromIndex: number, toIndex: number) =>
    invoke<void>("reorder_tabs", { fromIndex, toIndex }),
  restoreClosedTab: () => invoke<TabInfo | null>("restore_closed_tab"),
  goBack: (tabId: string) => invoke<void>("tab_go_back", { tabId }),
  goForward: (tabId: string) => invoke<void>("tab_go_forward", { tabId }),
  reloadTab: (tabId: string) => invoke<void>("tab_reload", { tabId }),
  setZoom: (tabId: string, zoomFactor: number) =>
    invoke<number>("tab_set_zoom", { tabId, zoomFactor }),
  findInPage: (tabId: string, query: string) =>
    invoke<void>("tab_find_in_page", { tabId, query }),
  setChromeHeight: (height: number) => invoke<void>("set_chrome_height", { height }),

  // Bookmarks
  getBookmarks: () => invoke<BookmarkTree>("get_bookmarks"),
  addBookmark: (folderId: string, title: string, url: string, favicon?: string | null) =>
    invoke<Bookmark>("add_bookmark", { folderId, title, url, favicon: favicon ?? null }),
  updateBookmark: (id: string, title: string, url: string, folderId: string) =>
    invoke<void>("update_bookmark", { id, title, url, folderId }),
  deleteBookmark: (id: string) => invoke<void>("delete_bookmark", { id }),
  createBookmarkFolder: (name: string, parentId?: string | null) =>
    invoke<BookmarkFolder>("create_bookmark_folder", { name, parentId: parentId ?? null }),
  renameBookmarkFolder: (id: string, name: string) =>
    invoke<void>("rename_bookmark_folder", { id, name }),
  deleteBookmarkFolder: (id: string) => invoke<void>("delete_bookmark_folder", { id }),
  searchBookmarks: (query: string) => invoke<Bookmark[]>("search_bookmarks", { query }),
  exportBookmarksHtml: () => invoke<string>("export_bookmarks_html"),
  importBookmarksHtml: (html: string, folderId: string) =>
    invoke<number>("import_bookmarks_html", { html, folderId }),

  // History & quick access
  getHistory: (query?: string, limit?: number) =>
    invoke<HistoryEntry[]>("get_history", { query: query ?? null, limit: limit ?? 300 }),
  getFrequentlyVisited: (limit = 8) =>
    invoke<HistoryEntry[]>("get_frequently_visited", { limit }),
  deleteHistoryEntry: (id: number) => invoke<void>("delete_history_entry", { id }),
  clearHistory: (period: string) => invoke<number>("clear_history", { period }),
  getQuickAccess: () => invoke<QuickAccessItem[]>("get_quick_access"),
  saveQuickAccess: (id: string | null, title: string, url: string) =>
    invoke<QuickAccessItem>("save_quick_access", { id, title, url }),
  deleteQuickAccess: (id: string) => invoke<void>("delete_quick_access", { id }),
  reorderQuickAccess: (orderedIds: string[]) =>
    invoke<void>("reorder_quick_access", { orderedIds }),

  // Downloads
  getDownloads: () => invoke<DownloadItem[]>("get_downloads"),
  removeDownload: (id: string) => invoke<void>("remove_download", { id }),
  cancelDownload: (id: string) => invoke<void>("cancel_download", { id }),
  clearDownloads: () => invoke<void>("clear_downloads"),
  openDownloadFile: (path: string) => invoke<void>("open_download_file", { path }),
  openDownloadFolder: (path: string) => invoke<void>("open_download_folder", { path }),

  // Settings & runtime info
  getSettings: () => invoke<BrowserSettings>("get_settings"),
  updateSettings: (newSettings: BrowserSettings) =>
    invoke<BrowserSettings>("update_settings", { newSettings }),
  resetSettings: () => invoke<BrowserSettings>("reset_settings"),
  getRuntimeInfo: () => invoke<RuntimeInfo>("get_runtime_info"),
  checkForUpdates: () =>
    invoke<{ currentVersion: string; latestVersion: string; updateAvailable: boolean; releaseUrl: string; installerSize: number; publishedAt: string | null }>("check_for_updates"),
  installUpdate: () =>
    invoke<{ currentVersion: string; latestVersion: string; updateAvailable: boolean; releaseUrl: string; installerSize: number; publishedAt: string | null }>("install_update"),
  getSiteDiagnostics: (host: string) =>
    invoke<{ host: string; profile: string; localFilterBlocked: boolean; webview2Version: string; regularStorage: boolean; recommendation: string }>("get_site_diagnostics", { host }),

  // Omnibox suggestions
  getSuggestions: (query: string, limit = 8) =>
    invoke<Suggestion[]>("get_suggestions", { query, limit }),

  // Password vault
  vaultStatus: () => invoke<VaultStatus>("vault_status"),
  vaultCreate: (masterPassword: string) => invoke<VaultStatus>("vault_create", { masterPassword }),
  vaultUnlock: (masterPassword: string) => invoke<VaultStatus>("vault_unlock", { masterPassword }),
  vaultLock: () => invoke<VaultStatus>("vault_lock"),
  listCredentials: (origin?: string | null) =>
    invoke<CredentialSummary[]>("list_credentials", { origin: origin ?? null }),
  saveCredential: (origin: string, username: string, password: string) =>
    invoke<CredentialSummary>("save_credential", { origin, username, password }),
  revealCredential: (id: string) => invoke<string>("reveal_credential", { id }),
  deleteCredential: (id: string) => invoke<void>("delete_credential", { id }),
  exportVault: () => invoke<string>("export_vault"),
  exportProfileBundle: (exportPassword: string) =>
    invoke<string>("export_profile_bundle", { exportPassword }),
  importProfileBundle: (exportPassword: string, bundle: string, replace = false) =>
    invoke<{ importedBookmarks: number; importedHistory: number; importedQuickAccess: number; importedCredentials: number; importedSitePreferences: number }>(
      "import_profile_bundle", { exportPassword, bundle, replace }
    ),

  // Favicon cache
  getFavicons: (hosts: string[]) => invoke<[string, string][]>("get_favicons", { hosts }),
  cacheFavicon: (host: string, data: string) => invoke<void>("cache_favicon", { host, data }),

  // Overlay menu window. The menu is a separate native window so it can float
  // above the website webview instead of being covered by it.
  showMenu: (
    requestId: string,
    x: number,
    y: number,
    width: number,
    entries: Array<{ id: string; label: string; hint?: string | null; icon?: string | null; danger?: boolean; disabled?: boolean; separator?: boolean }>
  ) => invoke<void>("show_menu", { requestId, x, y, width, entries }),
  hideMenu: () => invoke<void>("hide_menu"),
  menuSelect: (entryId: string) => invoke<void>("menu_select", { entryId }),
  onMenuSelect: (cb: (payload: { requestId: string; entryId: string }) => void): Promise<UnlistenFn> =>
    listen<{ requestId: string; entryId: string }>("velo:menu-select", (e) => cb(e.payload)),

  // Events
  onTabsUpdated: (cb: (snap: TabsSnapshot) => void): Promise<UnlistenFn> =>
    listen<TabsSnapshot>("velo:tabs-updated", (e) => cb(e.payload)),
  onDownloadsUpdated: (cb: () => void): Promise<UnlistenFn> =>
    listen("velo:downloads-updated", () => cb()),

  // Window controls
  minimizeWindow: () => getCurrentWindow().minimize(),
  toggleMaximizeWindow: () => getCurrentWindow().toggleMaximize(),
  closeWindow: () => getCurrentWindow().close(),
  toggleFullscreen: async () => {
    const win = getCurrentWindow();
    const isFs = await win.isFullscreen();
    await win.setFullscreen(!isFs);
  },
  startDragging: () => getCurrentWindow().startDragging(),

  // Native window metrics. `window.innerHeight` inside chrome-ui is only the
  // height of the chrome webview itself, not the OS window, so layout decisions
  // that need real window space must ask the window directly.
  getWindowLogicalHeight: async (): Promise<number> => {
    const win = getCurrentWindow();
    const [size, scale] = await Promise.all([win.innerSize(), win.scaleFactor()]);
    return size.height / (scale || 1);
  },
  onWindowResized: async (cb: (logicalHeight: number) => void): Promise<UnlistenFn> => {
    const win = getCurrentWindow();
    return win.onResized(async () => {
      try {
        const [size, scale] = await Promise.all([win.innerSize(), win.scaleFactor()]);
        cb(size.height / (scale || 1));
      } catch {
        /* ignore transient resize errors */
      }
    });
  },
};
