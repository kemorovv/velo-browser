import React, { useCallback, useRef, useState } from "react";
import { Plus, X, Minus, Square, Shield, Copy, RotateCw, Globe, Columns2 } from "lucide-react";
import type { TabInfo } from "../types/browser";
import { api } from "../services/tauriApi";
import { Popover, MenuItem, MenuSeparator } from "./ui/Popover";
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
  anchor: { x: number; y: number; width: number; height: number };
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
  const [context, setContext] = useState<ContextState | null>(null);
  const [closing, setClosing] = useState<Set<string>>(new Set());
  const timers = useRef<Map<string, number>>(new Map());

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
                const rect = e.currentTarget.getBoundingClientRect();
                setContext({
                  tabId: tab.id,
                  tab,
                  // Anchor the context menu to the tab itself rather than the
                  // pointer. Pointer coordinates can land at the very top edge
                  // and cause the menu to flip above the tab strip.
                  anchor: { x: rect.left, y: rect.top, width: rect.width, height: rect.height },
                });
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

      {context && (
        <Popover
          anchor={context.anchor}
          placement="bottom-start"
          minWidth={232}
          label="Действия с вкладкой"
          onClose={() => setContext(null)}
        >
          <MenuItem
            icon={<Copy size={14} />}
            label="Дублировать вкладку"
            onSelect={() => {
              onDuplicateTab(context.tabId);
              setContext(null);
            }}
          />
          <MenuItem
            icon={<RotateCw size={14} />}
            label="Перезагрузить"
            hint="Ctrl+R"
            onSelect={() => {
              onReloadTab(context.tabId);
              setContext(null);
            }}
          />
          <MenuItem
            icon={<Columns2 size={14} />}
            label="Новая вкладка справа"
            onSelect={() => {
              onNewTab();
              setContext(null);
            }}
          />
          <MenuSeparator />
          <MenuItem
            icon={<X size={14} />}
            label="Закрыть другие вкладки"
            disabled={tabs.length < 2}
            onSelect={() => {
              onCloseOtherTabs(context.tabId);
              setContext(null);
            }}
          />
          <MenuItem
            icon={<X size={14} />}
            label="Закрыть вкладку"
            hint="Ctrl+W"
            danger
            onSelect={() => {
              closeWithAnimation(context.tabId);
              setContext(null);
            }}
          />
        </Popover>
      )}
    </div>
  );
};
