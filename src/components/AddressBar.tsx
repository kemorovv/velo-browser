import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Lock,
  Search,
  Star,
  Download,
  MoreVertical,
  Shield,
  History,
  Bookmark as BookmarkIcon,
  Settings,
} from "lucide-react";
import type { TabInfo } from "../types/browser";

interface AddressBarProps {
  activeTab: TabInfo | null;
  inputRef: React.RefObject<HTMLInputElement>;
  isBookmarked: boolean;
  onNavigate: (value: string, openInNewTab?: boolean) => void;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  onToggleBookmark: () => void;
  onOpenInternal: (page: string) => void;
  onNewPrivateTab: () => void;
  onRestoreClosedTab: () => void;
}

export const AddressBar: React.FC<AddressBarProps> = ({
  activeTab,
  inputRef,
  isBookmarked,
  onNavigate,
  onBack,
  onForward,
  onReload,
  onToggleBookmark,
  onOpenInternal,
  onNewPrivateTab,
  onRestoreClosedTab,
}) => {
  const [value, setValue] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!activeTab) {
      setValue("");
    } else if (activeTab.url === "velo://newtab") {
      setValue("");
    } else {
      setValue(activeTab.url);
    }
  }, [activeTab?.id, activeTab?.url]);

  const isHttps = activeTab?.url.startsWith("https://") ?? false;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    onNavigate(value.trim(), false);
    inputRef.current?.blur();
  };

  return (
    <div className="velo-toolbar">
      <button className="velo-icon-btn" onClick={onBack} title="Назад (Alt+←)">
        <ArrowLeft size={16} />
      </button>
      <button className="velo-icon-btn" onClick={onForward} title="Вперёд (Alt+→)">
        <ArrowRight size={16} />
      </button>
      <button className="velo-icon-btn" onClick={onReload} title="Обновить (Ctrl+R)">
        <RotateCw size={15} />
      </button>

      <form className="velo-address-form" onSubmit={handleSubmit}>
        {isHttps ? (
          <Lock size={14} color="var(--velo-accent)" />
        ) : (
          <Search size={14} color="var(--velo-text-secondary)" />
        )}

        <input
          ref={inputRef}
          className="velo-address-input"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setValue(activeTab?.url === "velo://newtab" ? "" : activeTab?.url ?? "");
              e.currentTarget.blur();
            } else if (e.key === "Enter" && e.altKey) {
              e.preventDefault();
              if (value.trim()) onNavigate(value.trim(), true);
            }
          }}
          placeholder="Введите адрес сайта или поисковый запрос..."
          aria-label="Адресная строка"
        />

        {activeTab?.isPrivate && (
          <span className="velo-private-pill" title="Изолированный приватный профиль WebView2">
            <Shield size={11} />
            Приватный
          </span>
        )}
      </form>

      <button
        className={`velo-icon-btn ${isBookmarked ? "active" : ""}`}
        onClick={onToggleBookmark}
        title="Добавить страницу в закладки (Ctrl+D)"
      >
        <Star size={16} fill={isBookmarked ? "currentColor" : "none"} />
      </button>

      <button
        className="velo-icon-btn"
        onClick={() => onOpenInternal("velo://downloads")}
        title="Загрузки (Ctrl+J)"
      >
        <Download size={16} />
      </button>

      <div className="velo-menu-wrapper">
        <button
          className="velo-icon-btn"
          onClick={() => setMenuOpen((o) => !o)}
          title="Меню VELO"
          aria-label="Меню браузера"
        >
          <MoreVertical size={16} />
        </button>

        {menuOpen && (
          <div className="velo-menu-dropdown" onMouseLeave={() => setMenuOpen(false)}>
            <button
              className="velo-menu-item"
              onClick={() => {
                setMenuOpen(false);
                onNewPrivateTab();
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <Shield size={14} /> Новая приватная вкладка
              </span>
            </button>
            <button
              className="velo-menu-item"
              onClick={() => {
                setMenuOpen(false);
                onRestoreClosedTab();
              }}
            >
              <span>Восстановить закрытую</span>
              <span className="velo-shortcut-hint">Ctrl+Shift+T</span>
            </button>
            <button
              className="velo-menu-item"
              onClick={() => {
                setMenuOpen(false);
                onOpenInternal("velo://bookmarks");
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <BookmarkIcon size={14} /> Закладки
              </span>
            </button>
            <button
              className="velo-menu-item"
              onClick={() => {
                setMenuOpen(false);
                onOpenInternal("velo://history");
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <History size={14} /> История
              </span>
              <span className="velo-shortcut-hint">Ctrl+H</span>
            </button>
            <button
              className="velo-menu-item"
              onClick={() => {
                setMenuOpen(false);
                onOpenInternal("velo://downloads");
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <Download size={14} /> Загрузки
              </span>
              <span className="velo-shortcut-hint">Ctrl+J</span>
            </button>
            <button
              className="velo-menu-item"
              onClick={() => {
                setMenuOpen(false);
                onOpenInternal("velo://settings");
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <Settings size={14} /> Настройки
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
