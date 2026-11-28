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
  History,
  Bookmark as BookmarkIcon,
  Settings,
  KeyRound,
  ZoomIn,
  ZoomOut,
  PanelTopClose,
  Columns2,
  Undo2,
} from "lucide-react";
import type { Suggestion, TabInfo } from "../types/browser";
import { Popover, MenuItem, MenuSeparator } from "./ui/Popover";
import {
  AddressSuggestions,
  useSuggestions,
  useSuggestionKeynav,
} from "./AddressSuggestions";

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
  onMenuOpenChange: (open: boolean) => void;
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
  onMenuOpenChange,
}) => {
  const [value, setValue] = useState("");
  const [menuAnchor, setMenuAnchor] = useState<DOMRect | null>(null);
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

  const openMenu = () => {
    const rect = menuButtonRef.current?.getBoundingClientRect();
    if (rect) {
      setMenuAnchor(rect);
      onMenuOpenChange(true);
    }
  };

  const closeMenu = () => {
    setMenuAnchor(null);
    onMenuOpenChange(false);
  };

  const zoomPercent = Math.round((activeTab?.zoomFactor ?? 1) * 100);

  const menu = useMemo(
    () => (
      <>
        <MenuItem
          icon={<Columns2 size={14} />}
          label="Новая приватная вкладка"
          onSelect={onNewPrivateTab}
        />
        <MenuItem
          icon={<Undo2 size={14} />}
          label="Восстановить закрытую вкладку"
          hint="Ctrl+Shift+T"
          onSelect={onRestoreClosedTab}
        />
        <MenuItem
          icon={<Columns2 size={14} />}
          label="Закрыть другие вкладки"
          disabled={tabCount < 2}
          onSelect={onCloseOtherTabs}
        />
        <MenuSeparator />
        <MenuItem icon={<BookmarkIcon size={14} />} label="Закладки" onSelect={() => onOpenInternal("velo://bookmarks")} />
        <MenuItem icon={<History size={14} />} label="История" hint="Ctrl+H" onSelect={() => onOpenInternal("velo://history")} />
        <MenuItem icon={<Download size={14} />} label="Загрузки" hint="Ctrl+J" onSelect={() => onOpenInternal("velo://downloads")} />
        <MenuItem icon={<KeyRound size={14} />} label="Пароли" hint="Ctrl+Shift+P" onSelect={() => onOpenInternal("velo://passwords")} />
        <MenuSeparator />
        <MenuItem
          icon={<ZoomOut size={14} />}
          label={`Уменьшить (${zoomPercent}%)`}
          hint="Ctrl+−"
          onSelect={() => onZoom(-0.1)}
        />
        <MenuItem icon={<ZoomIn size={14} />} label="Увеличить" hint="Ctrl+=" onSelect={() => onZoom(0.1)} />
        <MenuItem label="Сбросить масштаб" hint="Ctrl+0" onSelect={onZoomReset} />
        <MenuSeparator />
        <MenuItem
          icon={<PanelTopClose size={14} />}
          label={showBookmarkBar ? "Скрыть панель закладок" : "Показать панель закладок"}
          onSelect={onToggleBookmarkBar}
        />
        <MenuItem icon={<Settings size={14} />} label="Настройки" onSelect={() => onOpenInternal("velo://settings")} />
      </>
    ),
    [
      onNewPrivateTab,
      onRestoreClosedTab,
      onCloseOtherTabs,
      onOpenInternal,
      onZoom,
      onZoomReset,
      onToggleBookmarkBar,
      showBookmarkBar,
      tabCount,
      zoomPercent,
    ]
  );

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
        className={`velo-icon-btn ${menuAnchor ? "active" : ""}`}
        onClick={() => (menuAnchor ? closeMenu() : openMenu())}
        title="Меню VELO"
        aria-label="Меню браузера"
        aria-haspopup="menu"
        aria-expanded={Boolean(menuAnchor)}
      >
        <MoreVertical size={16} />
      </button>

      {menuAnchor && (
        <Popover
          anchor={{
            x: menuAnchor.x,
            y: menuAnchor.y,
            width: menuAnchor.width,
            height: menuAnchor.height,
          }}
          placement="bottom-end"
          minWidth={258}
          label="Меню браузера"
          onClose={closeMenu}
        >
          {menu}
        </Popover>
      )}
    </div>
  );
};
