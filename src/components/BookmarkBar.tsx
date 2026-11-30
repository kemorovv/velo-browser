import React, { useCallback, useRef } from "react";
import { Globe } from "lucide-react";
import type { Bookmark } from "../types/browser";
import { useOverlayMenu } from "../hooks/useOverlayMenu";
import { useToast } from "./ui/Toast";
import type { MenuEntry } from "../menu/MenuSurface";

interface BookmarkBarProps {
  bookmarks: Bookmark[];
  onOpenUrl: (url: string) => void;
  onOpenInNewTab?: (url: string) => void;
  onDelete: (id: string) => void;
}

export const BookmarkBar: React.FC<BookmarkBarProps> = ({
  bookmarks,
  onOpenUrl,
  onOpenInNewTab,
  onDelete,
}) => {
  const toast = useToast();
  const activeRef = useRef<Bookmark | null>(null);

  const handleMenuSelect = useCallback(
    (entryId: string) => {
      const bm = activeRef.current;
      if (!bm) return;
      if (entryId === "open") {
        onOpenUrl(bm.url);
      } else if (entryId === "copyLink") {
        navigator.clipboard
          .writeText(bm.url)
          .then(() => toast.success("Адрес скопирован."))
          .catch((e) => toast.error(`Не удалось скопировать: ${e}`));
      } else if (entryId === "delete") {
        onDelete(bm.id);
      }
    },
    [onOpenUrl, onDelete, toast]
  );

  const { open: openMenu } = useOverlayMenu(handleMenuSelect);

  const openContextMenu = (bm: Bookmark, rect: DOMRect) => {
    activeRef.current = bm;
    const width = 224;
    const entries: MenuEntry[] = [
      { id: "open", label: "Открыть в этой вкладке", icon: "open" },
      { id: "copyLink", label: "Копировать адрес", icon: "copyLink" },
      { id: "sep1", label: "", separator: true },
      { id: "delete", label: "Удалить закладку", icon: "delete", danger: true },
    ];
    openMenu(entries, { left: rect.left, top: rect.bottom + 4 }, width);
  };

  const barItems = bookmarks.filter((b) => b.folderId === "bar");
  if (barItems.length === 0) return null;

  return (
    <div className="velo-bookmark-bar" aria-label="Панель закладок">
      {barItems.map((bm) => (
        <button
          key={bm.id}
          className="velo-bm-chip"
          onClick={() => onOpenUrl(bm.url)}
          onAuxClick={(e) => {
            if (e.button === 1) {
              e.preventDefault();
              (onOpenInNewTab ?? onOpenUrl)(bm.url);
            }
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            openContextMenu(bm, e.currentTarget.getBoundingClientRect());
          }}
          title={bm.url}
        >
          <Globe size={12} />
          <span>{bm.title}</span>
        </button>
      ))}
    </div>
  );
};
