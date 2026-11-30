import React, { useCallback, useRef, useState } from "react";
import { Plus, X, Minus, Square, Shield, Copy, Globe } from "lucide-react";
import type { TabInfo } from "../types/browser";
import { api } from "../services/tauriApi";
import { useOverlayMenu } from "../hooks/useOverlayMenu";
import type { MenuEntry } from "../menu/MenuSurface";
import veloIcon from "../assets/velo-icon.png";

interface TabBarProps {
  tabs: TabInfo[];
  activeTabId: string | null;
  favicons: Record<string, string>;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onDuplicateTab: (id: string) => void;
  onNewTab: () => void;
  onReorderTabs: (from: number, to: number) => void;
  onCloseOtherTabs: (keepId: string) => void;
  onReloadTab: (id: string) => void;
}

interface ContextState {
  tabId: string;
  tab: TabInfo;
}

/** Extracts the bare host so we can look up a cached favicon. */
function hostOf(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname;
  } catch {
    return "";
  }
}

const TabIcon: React.FC<{ tab: TabInfo; favicons: Record<string, string> }> = ({
  tab,
  favicons,
}) => {
  if (tab.isLoading) {
    return <span className="velo-spin-arc" aria-label="Загрузка" />;
  }
  if (tab.isPrivate) {
    return <Shield size={13} color="var(--velo-accent)" />;
  }

  const host = hostOf(tab.url);
  const data = host ? favicons[host] : undefined;
  if (data) {
    return <img src={data} alt="" className="velo-tab-favicon" draggable={false} />;
  }
  if (tab.isInternal || !host) {
    return <img src={veloIcon} alt="" className="velo-tab-favicon" draggable={false} />;
  }
  return <Globe size={13} color="var(--velo-text-secondary)" />;
};

export const TabBar: React.FC<TabBarProps> = ({
  tabs,
  activeTabId,
  favicons,
  onSelectTab,
  onCloseTab,
  onDuplicateTab,
  onNewTab,
  onReorderTabs,
  onCloseOtherTabs,
  onReloadTab,
}) => {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [closing, setClosing] = useState<Set<string>>(new Set());
  const timers = useRef<Map<string, number>>(new Map());
  // Which tab the open menu belongs to. A ref keeps the menu callback stable
  // without re-creating it on every context change.
  const contextRef = useRef<ContextState | null>(null);

  /**
   * Plays the collapse animation before the tab actually disappears, so closing
   * a tab reads as a motion rather than an instant pop. The backend call happens
   * immediately though — the animation is purely visual.
   */
  const closeWithAnimation = useCallback(
    (id: string) => {
      onCloseTab(id);
      setClosing((prev) => new Set(prev).add(id));
      const existing = timers.current.get(id);
      if (existing) window.clearTimeout(existing);
      timers.current.set(
        id,
        window.setTimeout(() => {
          setClosing((prev) => {
            const next = new Set(prev);
            next.delete(id);
            return next;
          });
          timers.current.delete(id);
        }, 170)
      );
    },
    [onCloseTab]
  );

  const handleMenuSelect = useCallback(
    (entryId: string) => {
      const current = contextRef.current;
      if (!current) return;
      switch (entryId) {
        case "duplicate":
          onDuplicateTab(current.tabId);
          break;
        case "reload":
          onReloadTab(current.tabId);
          break;
        case "newTabRight":
          onNewTab();
          break;
        case "closeOthers":
          onCloseOtherTabs(current.tabId);
          break;
        case "close":
          closeWithAnimation(current.tabId);
          break;
        default:
          break;
      }
    },
    [onDuplicateTab, onReloadTab, onNewTab, onCloseOtherTabs, closeWithAnimation]
  );

  const { open: openMenu } = useOverlayMenu(handleMenuSelect);

  const openContextMenu = (tab: TabInfo, rect: DOMRect) => {
    const next = { tabId: tab.id, tab };
    contextRef.current = next;

    const width = 236;
    const entries: MenuEntry[] = [
      { id: "duplicate", label: "Дублировать вкладку", icon: "duplicate" },
      { id: "reload", label: "Перезагрузить", hint: "Ctrl+R", icon: "reload" },
      { id: "newTabRight", label: "Новая вкладка справа", icon: "newTabRight" },
      { id: "sep1", label: "", separator: true },
      {
        id: "closeOthers",
        label: "Закрыть другие вкладки",
        icon: "closeOthers",
        disabled: tabs.length < 2,
      },
      { id: "close", label: "Закрыть вкладку", hint: "Ctrl+W", icon: "close", danger: true },
    ];
    openMenu(entries, { left: rect.left, top: rect.bottom + 4 }, width);
  };

  return (
    <div
      className="velo-tabbar"
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).closest("button, .velo-tab")) return;
        api.startDragging().catch(() => {});
      }}
    >
      <img src={veloIcon} alt="VELO" className="velo-brand-mark" />

      <div className="velo-tabs-scroll" role="tablist" aria-label="Вкладки браузера">
        {tabs.map((tab, idx) => {
          const isActive = tab.id === activeTabId;
          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              draggable
              onDragStart={() => setDragIndex(idx)}
              onDragOver={(e) => {
                e.preventDefault();
                setDropIndex(idx);
              }}
              onDragLeave={() => setDropIndex((d) => (d === idx ? null : d))}
              onDrop={(e) => {
                e.preventDefault();
                if (dragIndex !== null && dragIndex !== idx) {
                  onReorderTabs(dragIndex, idx);
                }
                setDragIndex(null);
                setDropIndex(null);
              }}
              onClick={() => onSelectTab(tab.id)}
              onAuxClick={(e) => {
                if (e.button === 1) {
                  e.preventDefault();
                  closeWithAnimation(tab.id);
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                openContextMenu(tab, e.currentTarget.getBoundingClientRect());
              }}
              className={[
                "velo-tab",
                isActive ? "active" : "",
                tab.isPrivate ? "private" : "",
                closing.has(tab.id) ? "is-closing" : "",
                dropIndex === idx && dragIndex !== null && dragIndex !== idx ? "velo-tab-drag-over" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              title={`${tab.title} — ${tab.url}`}
            >
              <TabIcon tab={tab} favicons={favicons} />

              <span className="velo-tab-title">{tab.title}</span>

              <button
                className="velo-tab-close"
                title="Дублировать вкладку"
                onClick={(e) => {
                  e.stopPropagation();
                  onDuplicateTab(tab.id);
                }}
              >
                <Copy size={11} />
              </button>

              <button
                className="velo-tab-close"
                title="Закрыть вкладку (Ctrl+W)"
                onClick={(e) => {
                  e.stopPropagation();
                  closeWithAnimation(tab.id);
                }}
              >
                <X size={12} />
              </button>
            </div>
          );
        })}

        <button
          className="velo-icon-btn"
          onClick={onNewTab}
          title="Новая вкладка (Ctrl+T)"
          aria-label="Новая вкладка"
        >
          <Plus size={16} />
        </button>
      </div>

      <div className="velo-win-controls">
        <button
          className="velo-win-btn"
          title="Свернуть"
          onClick={() => api.minimizeWindow().catch(() => {})}
        >
          <Minus size={14} />
        </button>
        <button
          className="velo-win-btn"
          title="Развернуть / Восстановить"
          onClick={() => api.toggleMaximizeWindow().catch(() => {})}
        >
          <Square size={12} />
        </button>
        <button
          className="velo-win-btn close"
          title="Закрыть VELO"
          onClick={() => api.closeWindow().catch(() => {})}
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
};
