export type ThemeMode = "light" | "dark" | "cream" | "black" | "system";
export type DensityMode = "comfortable" | "compact";
export type SearchEngineId = "google" | "bing" | "duckduckgo" | "startpage";

export interface TabInfo {
  id: string;
  webviewLabel: string;
  title: string;
  url: string;
  favicon: string | null;
  isLoading: boolean;
  isPrivate: boolean;
  isInternal: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  zoomFactor: number;
  errorMessage: string | null;
}

export interface TabsSnapshot {
  tabs: TabInfo[];
  activeTabId: string | null;
}

export interface BookmarkFolder {
  id: string;
  name: string;
  parentId: string | null;
  sortOrder: number;
}

export interface Bookmark {
  id: string;
  folderId: string;
  title: string;
  url: string;
  favicon: string | null;
  sortOrder: number;
  createdAt: string;
}

export interface BookmarkTree {
  folders: BookmarkFolder[];
  bookmarks: Bookmark[];
}

export interface HistoryEntry {
  id: number;
  url: string;
  title: string;
  favicon: string | null;
  visitCount: number;
  visitedAt: string;
}

export interface QuickAccessItem {
  id: string;
  title: string;
  url: string;
  favicon: string | null;
  sortOrder: number;
}

export interface DownloadItem {
  id: string;
  url: string;
  filename: string;
  savePath: string;
  totalBytes: number | null;
  receivedBytes: number;
  status: "in_progress" | "completed" | "failed" | "cancelled";
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface BrowserSettings {
  startupBehavior: "newtab" | "homepage";
  homepage: string;
  searchEngine: SearchEngineId;
  theme: ThemeMode;
  density: DensityMode;
  tabLayout: "horizontal";
  showBookmarkBar: boolean;
  blockThirdPartyCookies: boolean;
  blockPopups: boolean;
  enableLocalFilter: boolean;
  sendDoNotTrack: boolean;
  downloadDir: string;
  askWhereToSave: boolean;
  hardwareAcceleration: boolean;
  suspendInactiveTabs: boolean;
}

export interface RuntimeInfo {
  appVersion: string;
  buildNumber: string;
  webview2Version: string;
  platform: string;
  filterRulesCount: number;
}

export type SuggestionKind = "bookmark" | "history" | "quick_access" | "search";

export interface Suggestion {
  kind: SuggestionKind;
  title: string;
  url: string;
  host: string;
  visitCount: number;
}

export interface CredentialSummary {
  id: string;
  origin: string;
  username: string;
  createdAt: string;
  updatedAt: string;
  lastUsedAt: string | null;
}

export interface VaultStatus {
  initialized: boolean;
  unlocked: boolean;
  credentialCount: number;
  kdfMCost: number;
  kdfTCost: number;
  kdfPCost: number;
}
