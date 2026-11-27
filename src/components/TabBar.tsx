import React, { useState } from "react";
import { Plus, X, Minus, Square, Shield, Copy } from "lucide-react";
import type { TabInfo } from "../types/browser";
import { api } from "../services/tauriApi";
import veloIcon from "../assets/velo-icon.png";

interface TabBarProps {
  tabs: TabInfo[];
  activeTabId: string | null;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onDuplicateTab: (id: string) => void;
  onNewTab: () => void;
  onReorderTabs: (from: number, to: number) => void;
}

export const TabBar: React.FC<TabBarProps> = ({
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onDuplicateTab,
  onNewTab,
  onReorderTabs,
}) => {
  const [dragIndex, setDragIndex] = useState<number | null>(null);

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
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragIndex !== null && dragIndex !== idx) {
                  onReorderTabs(dragIndex, idx);
                }
                setDragIndex(null);
              }}
              onClick={() => onSelectTab(tab.id)}
              onAuxClick={(e) => {
                if (e.button === 1) {
                  e.preventDefault();
                  onCloseTab(tab.id);
                }
              }}
              className={`velo-tab ${isActive ? "active" : ""} ${tab.isPrivate ? "private" : ""}`}
              title={`${tab.title} — ${tab.url}`}
            >
              {tab.isLoading ? (
                <span className="velo-spinner" aria-label="Загрузка" />
              ) : tab.isPrivate ? (
                <Shield size={13} color="var(--velo-accent)" />
              ) : null}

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
                  onCloseTab(tab.id);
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
