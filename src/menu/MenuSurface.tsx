import React, { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import {
  Bookmark as BookmarkIcon,
  Check,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  History,
  KeyRound,
  PanelBottomDashed,
  PanelTopClose,
  RotateCw,
  Settings,
  Shield,
  Star,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

export interface MenuEntry {
  id: string;
  label: string;
  hint?: string | null;
  icon?: string | null;
  danger?: boolean;
  disabled?: boolean;
  separator?: boolean;
}

interface MenuPayload {
  requestId: string;
  entries: MenuEntry[];
  theme: string;
  width: number;
  height: number;
}

/** Maps the small icon keys sent from the chrome UI to real icons. */
const ICONS: Record<string, React.ReactNode> = {
  private: <Shield size={14} />,
  restore: <Undo2 size={14} />,
  closeOthers: <X size={14} />,
  bookmarks: <BookmarkIcon size={14} />,
  history: <History size={14} />,
  downloads: <Download size={14} />,
  passwords: <KeyRound size={14} />,
  zoomOut: <ZoomOut size={14} />,
  zoomIn: <ZoomIn size={14} />,
  zoomReset: <PanelBottomDashed size={14} />,
  bookmarkBar: <PanelTopClose size={14} />,
  settings: <Settings size={14} />,
  duplicate: <Copy size={14} />,
  reload: <RotateCw size={14} />,
  newTabRight: <Columns2 size={14} />,
  close: <X size={14} />,
  open: <ExternalLink size={14} />,
  copyLink: <Copy size={14} />,
  delete: <Trash2 size={14} />,
  star: <Star size={14} />,
  check: <Check size={14} />,
};

const THEME_VALUES = new Set(["light", "dark", "cream", "black"]);

/**
 * Rendered in the dedicated overlay window (`index.html#menu`).
 *
 * Keeping the menu in its own native window is what lets it float above the
 * website webview: sibling child webviews cannot be made transparent, so a
 * dropdown drawn inside the chrome webview is always covered by the page.
 */
export const MenuSurface: React.FC = () => {
  const [payload, setPayload] = useState<MenuPayload | null>(null);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    const unlisten = listen<MenuPayload>("velo:menu-payload", (event) => {
      const next = event.payload;
      setPayload(next);
      setActive(-1);

      // Match the browser theme so the panel does not flicker between palettes.
      const root = document.documentElement;
      const theme = THEME_VALUES.has(next.theme) ? next.theme : "dark";
      root.dataset.theme = theme;
      root.dataset.density = "comfortable";
    });
    return () => {
      unlisten.then((u) => u()).catch(() => {});
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!payload) return;
      const rows = payload.entries.map((entry, index) => ({ entry, index }))
        .filter((r) => !r.entry.separator && !r.entry.disabled);

      if (e.key === "Escape") {
        e.preventDefault();
        invoke("hide_menu").catch(() => {});
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (rows.length === 0) return;
        const current = rows.findIndex((r) => r.index === active);
        const step = e.key === "ArrowDown" ? 1 : -1;
        const next = rows[(current + step + rows.length) % rows.length];
        setActive(next ? next.index : -1);
        return;
      }
      if (e.key === "Enter" && active >= 0) {
        e.preventDefault();
        const entry = payload.entries[active];
        if (entry && !entry.disabled && !entry.separator) {
          invoke("menu_select", { entryId: entry.id }).catch(() => {});
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [payload, active]);

  if (!payload) {
    return <div className="velo-menu-surface" />;
  }

  return (
    <div className="velo-menu-surface" role="menu" aria-label="Меню VELO">
      {payload.entries.map((entry, index) =>
        entry.separator ? (
          <div key={`sep-${index}`} className="velo-menu-sep" role="separator" />
        ) : (
          <button
            key={entry.id}
            type="button"
            role="menuitem"
            disabled={entry.disabled}
            className={[
              "velo-menu-item",
              entry.danger ? "is-danger" : "",
              active === index ? "is-active" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            onMouseEnter={() => setActive(index)}
            onClick={() => invoke("menu_select", { entryId: entry.id }).catch(() => {})}
          >
            <span className="velo-menu-item-label">
              {entry.icon ? ICONS[entry.icon] ?? null : null}
              {entry.label}
            </span>
            {entry.hint ? <span className="velo-shortcut-hint">{entry.hint}</span> : null}
          </button>
        )
      )}
    </div>
  );
};
