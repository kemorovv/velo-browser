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
import { PasswordsPage } from "../pages/PasswordsPage";
import { ErrorPage } from "../pages/ErrorPage";
import { ToastProvider } from "../components/ui/Toast";
import { api } from "../services/tauriApi";
import { useTheme } from "../hooks/useTheme";
import { useShortcuts } from "../hooks/useShortcuts";
import { useFavicons } from "../hooks/useFavicons";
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

const AppInner: React.FC = () => {
  const [tabs, setTabs] = useState<TabInfo[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [settings, setSettings] = useState<BrowserSettings>(DEFAULT_SETTINGS);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [findOpen, setFindOpen] = useState(false);
  const [navError, setNavError] = useState<string | null>(null);
  const [hasPendingDownloads, setHasPendingDownloads] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [winHeight, setWinHeight] = useState(0);

  const addressInputRef = useRef<HTMLInputElement>(null);
  const chromeRef = useRef<HTMLDivElement>(null);
  const lastChromeHeight = useRef(0);

  useTheme(settings.theme, settings.density);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? null,
    [tabs, activeTabId]
  );

  const favicons = useFavicons(tabs);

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

  // Track whether any download is running, to show the toolbar pulse badge.
  useEffect(() => {
    const refresh = () => {
      api
        .getDownloads()
        .then((items) => setHasPendingDownloads(items.some((d) => d.status === "in_progress")))
        .catch(() => {});
    };
    refresh();
    const unlistenPromise = api.onDownloadsUpdated(refresh);
    return () => {
      unlistenPromise.then((u) => u()).catch(() => {});
    };
  }, []);

  // Track the real OS window height. The chrome webview only occupies the
  // toolbar strip, so its own innerHeight cannot be used to decide how much
  // room a dropdown may take from the website.
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      try {
        const h = await api.getWindowLogicalHeight();
        if (!cancelled) setWinHeight(h);
        unlisten = await api.onWindowResized((next) => {
          if (!cancelled) setWinHeight(next);
        });
      } catch {
        // Outside Tauri (preview) the fallback keeps layout sane.
      }
    })();
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  // Synchronize the exact chrome header height with the native WebView2 child
  // bounds. Skipping sub-pixel changes avoids a resize feedback loop where each
  // layout pass nudges the height and triggers another pass.
  useEffect(() => {
    if (!chromeRef.current) return;
    const syncHeight = () => {
      if (!chromeRef.current) return;
      const base = chromeRef.current.getBoundingClientRect().height;
      // The dropdown is portaled inside the chrome webview, but the website is a
      // separate native child WebView2 that paints over it. Reserve room for the
      // menu in the native layout, capped so the page never collapses entirely.
      const reserve = menuOpen
        ? Math.min(420, Math.max(0, (winHeight || 900) - base - 120))
        : 0;
      const h = base + reserve;
      if (h > 0 && Math.abs(h - lastChromeHeight.current) >= 1) {
        lastChromeHeight.current = h;
        api.setChromeHeight(Math.ceil(h)).catch(() => {});
      }
    };
    syncHeight();
    const ro = new ResizeObserver(syncHeight);
    ro.observe(chromeRef.current);
    window.addEventListener("resize", syncHeight);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", syncHeight);
    };
  }, [settings.showBookmarkBar, settings.density, findOpen, bookmarks.length, menuOpen, winHeight]);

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

  const handleZoom = useCallback(
    (delta: number) => {
      if (!activeTab) return;
      const next = Math.min(3, Math.max(0.25, activeTab.zoomFactor + delta));
      api.setZoom(activeTab.id, next).catch(() => {});
    },
    [activeTab]
  );

  const handleCloseOtherTabs = useCallback(
    async (keepId: string) => {
      const others = tabs.filter((t) => t.id !== keepId);
      await Promise.all(others.map((t) => api.closeTab(t.id).catch(() => {})));
      await api.switchTab(keepId).catch(() => {});
    },
    [tabs]
  );

  const handleToggleBookmarkBar = useCallback(() => {
    setSettings((prev) => {
      const next = { ...prev, showBookmarkBar: !prev.showBookmarkBar };
      api.updateSettings(next).catch(() => {});
      return next;
    });
  }, []);

  // Stable handler object so useShortcuts does not re-subscribe every render.
  const shortcuts = useMemo(
    () => ({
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
      onOpenPasswords: () => handleNavigate("velo://passwords"),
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
      onZoomIn: () => handleZoom(0.1),
      onZoomOut: () => handleZoom(-0.1),
      onZoomReset: () => {
        if (activeTab) api.setZoom(activeTab.id, 1.0);
      },
      onToggleFullscreen: () => api.toggleFullscreen(),
    }),
    [activeTabId, activeTab, tabs, handleToggleBookmark, handleNavigate, handleZoom]
  );

  useShortcuts(shortcuts);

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
      case "velo://passwords":
        return <PasswordsPage />;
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
          favicons={favicons}
          onSelectTab={(id) => api.switchTab(id)}
          onCloseTab={(id) => api.closeTab(id)}
          onDuplicateTab={(id) => api.duplicateTab(id)}
          onNewTab={() => api.createTab("velo://newtab", false)}
          onReorderTabs={(from, to) => api.reorderTabs(from, to)}
          onCloseOtherTabs={handleCloseOtherTabs}
          onReloadTab={(id) => api.reloadTab(id)}
        />

        <AddressBar
          activeTab={activeTab}
          inputRef={addressInputRef}
          isBookmarked={isCurrentBookmarked}
          tabCount={tabs.length}
          showBookmarkBar={settings.showBookmarkBar}
          hasPendingDownloads={hasPendingDownloads}
          onNavigate={handleNavigate}
          onBack={() => activeTabId && api.goBack(activeTabId)}
          onForward={() => activeTabId && api.goForward(activeTabId)}
          onReload={() => activeTabId && api.reloadTab(activeTabId)}
          onToggleBookmark={handleToggleBookmark}
          onOpenInternal={(page) => handleNavigate(page)}
          onNewPrivateTab={() => api.createTab("velo://newtab", true)}
          onRestoreClosedTab={() => api.restoreClosedTab()}
          onCloseOtherTabs={() => activeTabId && handleCloseOtherTabs(activeTabId)}
          onZoom={handleZoom}
          onZoomReset={() => activeTab && api.setZoom(activeTab.id, 1.0)}
          onToggleBookmarkBar={handleToggleBookmarkBar}
          onMenuOpenChange={setMenuOpen}
        />

        {settings.showBookmarkBar && (
          <BookmarkBar
            bookmarks={bookmarks}
            onOpenUrl={(u) => handleNavigate(u)}
            onDelete={async (id) => {
              await api.deleteBookmark(id);
              loadBookmarks();
            }}
          />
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

export const App: React.FC = () => (
  <ToastProvider>
    <AppInner />
  </ToastProvider>
);
