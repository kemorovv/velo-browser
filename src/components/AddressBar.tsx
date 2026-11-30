import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
} from "lucide-react";
import type { Suggestion, TabInfo } from "../types/browser";
import {
  AddressSuggestions,
  useSuggestions,
  useSuggestionKeynav,
} from "./AddressSuggestions";
import { useOverlayMenu } from "../hooks/useOverlayMenu";
import type { MenuEntry } from "../menu/MenuSurface";

interface AddressBarProps {
  activeTab: TabInfo | null;
  inputRef: React.RefObject<HTMLInputElement>;
  isBookmarked: boolean;
  tabCount: number;
  showBookmarkBar: boolean;
  hasPendingDownloads: boolean;
  onNavigate: (value: string, openInNewTab?: boolean) => void;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  onToggleBookmark: () => void;
  onOpenInternal: (page: string) => void;
  onNewPrivateTab: () => void;
  onRestoreClosedTab: () => void;
  onCloseOtherTabs: () => void;
  onZoom: (delta: number) => void;
  onZoomReset: () => void;
  onToggleBookmarkBar: () => void;
}

export const AddressBar: React.FC<AddressBarProps> = ({
  activeTab,
  inputRef,
  isBookmarked,
  tabCount,
  showBookmarkBar,
  hasPendingDownloads,
  onNavigate,
  onBack,
  onForward,
  onReload,
  onToggleBookmark,
  onOpenInternal,
  onNewPrivateTab,
  onRestoreClosedTab,
  onCloseOtherTabs,
  onZoom,
  onZoomReset,
  onToggleBookmarkBar,
}) => {
  const [value, setValue] = useState("");
  const [editing, setEditing] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!activeTab || activeTab.url === "velo://newtab") {
      setValue("");
    } else {
      setValue(activeTab.url);
    }
  }, [activeTab?.id, activeTab?.url]);

  const isHttps = activeTab?.url.startsWith("https://") ?? false;
  const isLoading = activeTab?.isLoading ?? false;

  const suggestions = useSuggestions(value, editing);

  const acceptSuggestion = useCallback(
    (item: Suggestion) => {
      setEditing(false);
      inputRef.current?.blur();
      onNavigate(item.url, false);
    },
    [inputRef, onNavigate]
  );

  const dismiss = useCallback(() => setEditing(false), []);

  const { activeIndex, setActiveIndex, handleKeyDown } = useSuggestionKeynav(
    suggestions,
    acceptSuggestion,
    dismiss
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    setEditing(false);
    onNavigate(value.trim(), false);
    inputRef.current?.blur();
  };

  const zoomPercent = Math.round((activeTab?.zoomFactor ?? 1) * 100);

  const handleMenuSelect = useCallback(
    (entryId: string) => {
      switch (entryId) {
        case "private":
          onNewPrivateTab();
          break;
        case "restore":
          onRestoreClosedTab();
          break;
        case "closeOthers":
          onCloseOtherTabs();
          break;
        case "bookmarks":
          onOpenInternal("velo://bookmarks");
          break;
        case "history":
          onOpenInternal("velo://history");
          break;
        case "downloads":
          onOpenInternal("velo://downloads");
          break;
        case "passwords":
          onOpenInternal("velo://passwords");
          break;
        case "zoomOut":
          onZoom(-0.1);
          break;
        case "zoomIn":
          onZoom(0.1);
          break;
        case "zoomReset":
          onZoomReset();
          break;
        case "bookmarkBar":
          onToggleBookmarkBar();
          break;
        case "settings":
          onOpenInternal("velo://settings");
          break;
        default:
          break;
      }
    },
    [
      onNewPrivateTab,
      onRestoreClosedTab,
      onCloseOtherTabs,
      onOpenInternal,
      onZoom,
      onZoomReset,
      onToggleBookmarkBar,
    ]
  );

  const { open: openMenu } = useOverlayMenu(handleMenuSelect);

  const menuEntries = useMemo<MenuEntry[]>(
    () => [
      { id: "private", label: "Новая приватная вкладка", icon: "private" },
      { id: "restore", label: "Восстановить закрытую вкладку", hint: "Ctrl+Shift+T", icon: "restore" },
      { id: "closeOthers", label: "Закрыть другие вкладки", icon: "closeOthers", disabled: tabCount < 2 },
      { id: "sep1", label: "", separator: true },
      { id: "bookmarks", label: "Закладки", icon: "bookmarks" },
      { id: "history", label: "История", hint: "Ctrl+H", icon: "history" },
      { id: "downloads", label: "Загрузки", hint: "Ctrl+J", icon: "downloads" },
      { id: "passwords", label: "Пароли", hint: "Ctrl+Shift+P", icon: "passwords" },
      { id: "sep2", label: "", separator: true },
      { id: "zoomOut", label: `Уменьшить (${zoomPercent}%)`, hint: "Ctrl+−", icon: "zoomOut" },
      { id: "zoomIn", label: "Увеличить", hint: "Ctrl+=", icon: "zoomIn" },
      { id: "zoomReset", label: "Сбросить масштаб", hint: "Ctrl+0", icon: "zoomReset" },
      { id: "sep3", label: "", separator: true },
      {
        id: "bookmarkBar",
        label: showBookmarkBar ? "Скрыть панель закладок" : "Показать панель закладок",
        icon: "bookmarkBar",
      },
      { id: "settings", label: "Настройки", icon: "settings" },
    ],
    [zoomPercent, showBookmarkBar, tabCount]
  );

  const toggleMenu = () => {
    const rect = menuButtonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = 258;
    openMenu(menuEntries, { left: rect.right - width, top: rect.bottom + 4 }, width);
  };

  return (
    <div className="velo-toolbar">
      <button
        className="velo-icon-btn"
        onClick={onBack}
        title="Назад (Alt+←)"
        disabled={!activeTab || activeTab.isInternal}
      >
        <ArrowLeft size={16} />
      </button>
      <button
        className="velo-icon-btn"
        onClick={onForward}
        title="Вперёд (Alt+→)"
        disabled={!activeTab || activeTab.isInternal}
      >
        <ArrowRight size={16} />
      </button>
      <button
        className={`velo-icon-btn ${isLoading ? "is-spinning" : ""}`}
        onClick={onReload}
        title="Обновить (Ctrl+R)"
      >
        <RotateCw size={15} />
      </button>

      <div className="velo-address-wrapper">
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
            onChange={(e) => {
              setValue(e.target.value);
              setEditing(true);
            }}
            onFocus={(e) => {
              e.currentTarget.select();
              setEditing(true);
            }}
            onBlur={() => {
              // Delayed so a pointerdown on a suggestion still lands first.
              window.setTimeout(() => setEditing(false), 120);
            }}
            onKeyDown={(e) => {
              if (handleKeyDown(e)) return;
              if (e.key === "Escape") {
                setValue(activeTab?.url === "velo://newtab" ? "" : activeTab?.url ?? "");
                setEditing(false);
                e.currentTarget.blur();
              } else if (e.key === "Enter" && e.altKey) {
                e.preventDefault();
                if (value.trim()) onNavigate(value.trim(), true);
              }
            }}
            placeholder="Введите адрес сайта или поисковый запрос..."
            aria-label="Адресная строка"
            aria-autocomplete="list"
            aria-expanded={editing && suggestions.length > 0}
          />

          {activeTab?.isPrivate && (
            <span className="velo-private-pill" title="Изолированный приватный профиль WebView2">
              <Shield size={11} />
              Приватный
            </span>
          )}
        </form>

        {editing && (
          <AddressSuggestions
            items={suggestions}
            activeIndex={activeIndex}
            query={value}
            onHover={setActiveIndex}
            onPick={(item, openInNewTab) => {
              setEditing(false);
              inputRef.current?.blur();
              onNavigate(item.url, openInNewTab);
            }}
          />
        )}

        <div className="velo-progress" aria-hidden={!isLoading}>
          <div
            className="velo-progress-fill"
            style={{
              transform: `scaleX(${isLoading ? 0.72 : 1})`,
              opacity: isLoading ? 1 : 0,
            }}
          />
        </div>
      </div>

      <button
        className={`velo-icon-btn ${isBookmarked ? "active" : ""}`}
        onClick={onToggleBookmark}
        title="Добавить страницу в закладки (Ctrl+D)"
      >
        <Star size={16} fill={isBookmarked ? "currentColor" : "none"} />
      </button>

      <button
        className={`velo-icon-btn velo-dl-badge`}
        onClick={() => onOpenInternal("velo://downloads")}
        title="Загрузки (Ctrl+J)"
      >
        <Download size={16} />
        {hasPendingDownloads && <span className="velo-dl-badge-dot" />}
      </button>

      <button
        ref={menuButtonRef}
        className="velo-icon-btn"
        onClick={toggleMenu}
        title="Меню VELO"
        aria-label="Меню браузера"
        aria-haspopup="menu"
      >
        <MoreVertical size={16} />
      </button>
    </div>
  );
};
