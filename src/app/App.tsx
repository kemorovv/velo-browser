import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TabBar } from "../components/TabBar";
import { AddressBar } from "../components/AddressBar";
import { BookmarkBar } from "../components/BookmarkBar";
import { FindBar } from "../components/FindBar";
import { NewTabPage } from "../pages/NewTabPage";
import { BookmarksPage } from "../pages/BookmarksPage";
import { HistoryPage } from "../pages/HistoryPage";
import { DownloadsPage } from "../pages/DownloadsPage";
import { SettingsPage } from "../pages/SettingsPage";
import { ErrorPage } from "../pages/ErrorPage";
import { api } from "../services/tauriApi";
import { useTheme } from "../hooks/useTheme";
import { useShortcuts } from "../hooks/useShortcuts";
import type { Bookmark, BrowserSettings, TabInfo } from "../types/browser";

const DEFAULT_SETTINGS: BrowserSettings = {
  startupBehavior: "newtab",
  homepage: "velo://newtab",
  searchEngine: "google",
  theme: "system",
  density: "comfortable",
  tabLayout: "horizontal",
  showBookmarkBar: true,
  blockThirdPartyCookies: true,
  blockPopups: true,
  enableLocalFilter: false,
  sendDoNotTrack: true,
  downloadDir: "",
  askWhereToSave: false,
  hardwareAcceleration: true,
  suspendInactiveTabs: true,
};

export const App: React.FC = () => {
  const [tabs, setTabs] = useState<TabInfo[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [settings, setSettings] = useState<BrowserSettings>(DEFAULT_SETTINGS);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [findOpen, setFindOpen] = useState(false);
  const [navError, setNavError] = useState<string | null>(null);

  const addressInputRef = useRef<HTMLInputElement>(null);
  const chromeRef = useRef<HTMLDivElement>(null);

  useTheme(settings.theme, settings.density);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? null,
    [tabs, activeTabId]
  );

  const loadBookmarks = useCallback(async () => {
    try {
      const tree = await api.getBookmarks();
      setBookmarks(tree.bookmarks);
    } catch {
      // ignore outside Tauri
    }
  }, []);

  useEffect(() => {
    api.getTabsState().then((snap) => {
      setTabs(snap.tabs);
      setActiveTabId(snap.activeTabId);
    }).catch(() => {});

    api.getSettings().then(setSettings).catch(() => {});
    loadBookmarks();

    const unlistenPromise = api.onTabsUpdated((snap) => {
      setTabs(snap.tabs);
      setActiveTabId(snap.activeTabId);
    });
    return () => {
      unlistenPromise.then((u) => u()).catch(() => {});
    };
  }, [loadBookmarks]);

  // Synchronize exact chrome header height with native WebView2 child bounds
  useEffect(() => {
    if (!chromeRef.current) return;
    const syncHeight = () => {
      if (!chromeRef.current) return;
      const h = chromeRef.current.getBoundingClientRect().height;
      if (h > 0) api.setChromeHeight(Math.ceil(h)).catch(() => {});
    };
    syncHeight();
    const ro = new ResizeObserver(syncHeight);
    ro.observe(chromeRef.current);
    return () => ro.disconnect();
  }, [settings.showBookmarkBar, settings.density, findOpen, bookmarks.length]);

  const handleNavigate = useCallback(
    async (input: string, openInNewTab = false) => {
      setNavError(null);
      try {
        if (openInNewTab || !activeTabId) {
          await api.createTab(input, false);
        } else {
          await api.navigateTab(activeTabId, input);
        }
      } catch (err) {
        setNavError(String(err));
      }
    },
    [activeTabId]
  );

  const isCurrentBookmarked = Boolean(
    activeTab && !activeTab.isInternal && bookmarks.some((b) => b.url === activeTab.url)
  );

  const handleToggleBookmark = useCallback(async () => {
    if (!activeTab || activeTab.isInternal) return;
    const existing = bookmarks.find((b) => b.url === activeTab.url);
    if (existing) {
      await api.deleteBookmark(existing.id);
    } else {
      await api.addBookmark("bar", activeTab.title || activeTab.url, activeTab.url, activeTab.favicon);
    }
    loadBookmarks();
  }, [activeTab, bookmarks, loadBookmarks]);

  useShortcuts({
    onNewTab: () => api.createTab("velo://newtab", false),
    onCloseTab: () => {
      if (activeTabId) api.closeTab(activeTabId);
    },
    onRestoreTab: () => api.restoreClosedTab(),
    onFocusAddress: () => {
      addressInputRef.current?.focus();
      addressInputRef.current?.select();
    },
    onReload: () => {
      if (activeTabId) api.reloadTab(activeTabId);
    },
    onBookmarkPage: handleToggleBookmark,
    onOpenHistory: () => handleNavigate("velo://history"),
    onOpenDownloads: () => handleNavigate("velo://downloads"),
    onToggleFind: () => setFindOpen((v) => !v),
    onNextTab: () => {
      if (tabs.length < 2 || !activeTabId) return;
      const i = tabs.findIndex((t) => t.id === activeTabId);
      api.switchTab(tabs[(i + 1) % tabs.length].id);
    },
    onPrevTab: () => {
      if (tabs.length < 2 || !activeTabId) return;
      const i = tabs.findIndex((t) => t.id === activeTabId);
      api.switchTab(tabs[(i - 1 + tabs.length) % tabs.length].id);
    },
    onBack: () => {
      if (activeTabId) api.goBack(activeTabId);
    },
    onForward: () => {
      if (activeTabId) api.goForward(activeTabId);
    },
    onZoomIn: () => {
      if (activeTab) api.setZoom(activeTab.id, activeTab.zoomFactor + 0.1);
    },
    onZoomOut: () => {
      if (activeTab) api.setZoom(activeTab.id, activeTab.zoomFactor - 0.1);
    },
    onZoomReset: () => {
      if (activeTab) api.setZoom(activeTab.id, 1.0);
    },
    onToggleFullscreen: () => api.toggleFullscreen(),
  });

  const renderInternalPage = () => {
    if (navError && activeTab) {
      return (
        <ErrorPage
          url={activeTab.url}
          message={navError}
          onRetry={() => handleNavigate(activeTab.url)}
          onHome={() => handleNavigate("velo://newtab")}
        />
      );
    }

    if (!activeTab || !activeTab.isInternal) return null;

    switch (activeTab.url) {
      case "velo://bookmarks":
        return <BookmarksPage onOpenUrl={(u) => handleNavigate(u)} onChanged={loadBookmarks} />;
      case "velo://history":
        return <HistoryPage onOpenUrl={(u) => handleNavigate(u)} />;
      case "velo://downloads":
        return <DownloadsPage />;
      case "velo://settings":
        return (
          <SettingsPage
            settings={settings}
            onUpdate={async (next) => {
              const saved = await api.updateSettings(next);
              setSettings(saved);
            }}
            onReset={async () => {
              const reset = await api.resetSettings();
              setSettings(reset);
            }}
          />
        );
      default:
        return (
          <NewTabPage
            isPrivate={activeTab.isPrivate}
            onNavigate={(q) => handleNavigate(q)}
            onOpenSettings={() => handleNavigate("velo://settings")}
          />
        );
    }
  };

  return (
    <div className="velo-shell">
      <header ref={chromeRef} className="velo-chrome">
        <TabBar
          tabs={tabs}
          activeTabId={activeTabId}
          onSelectTab={(id) => api.switchTab(id)}
          onCloseTab={(id) => api.closeTab(id)}
          onDuplicateTab={(id) => api.duplicateTab(id)}
          onNewTab={() => api.createTab("velo://newtab", false)}
          onReorderTabs={(from, to) => api.reorderTabs(from, to)}
        />

        <AddressBar
          activeTab={activeTab}
          inputRef={addressInputRef}
          isBookmarked={isCurrentBookmarked}
          onNavigate={handleNavigate}
          onBack={() => activeTabId && api.goBack(activeTabId)}
          onForward={() => activeTabId && api.goForward(activeTabId)}
          onReload={() => activeTabId && api.reloadTab(activeTabId)}
          onToggleBookmark={handleToggleBookmark}
          onOpenInternal={(page) => handleNavigate(page)}
          onNewPrivateTab={() => api.createTab("velo://newtab", true)}
          onRestoreClosedTab={() => api.restoreClosedTab()}
        />

        {settings.showBookmarkBar && (
          <BookmarkBar bookmarks={bookmarks} onOpenUrl={(u) => handleNavigate(u)} />
        )}

        {findOpen && activeTabId && (
          <FindBar
            onSearch={(q) => api.findInPage(activeTabId, q)}
            onClose={() => setFindOpen(false)}
          />
        )}
      </header>

      {renderInternalPage()}
    </div>
  );
};
