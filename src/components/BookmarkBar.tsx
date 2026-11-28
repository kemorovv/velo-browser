import React, { useState } from "react";
import { Globe, X, ExternalLink, Copy } from "lucide-react";
import type { Bookmark } from "../types/browser";
import { Popover, MenuItem, MenuSeparator } from "./ui/Popover";
import { useToast } from "./ui/Toast";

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
  const [context, setContext] = useState<{ bm: Bookmark; rect: DOMRect } | null>(null);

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
            setContext({ bm, rect: new DOMRect(e.clientX, e.clientY, 0, 0) });
          }}
          title={bm.url}
        >
          <Globe size={12} />
          <span>{bm.title}</span>
        </button>
      ))}

      {context && (
        <Popover
          anchor={{
            x: context.rect.x,
            y: context.rect.y,
            width: context.rect.width,
            height: context.rect.height,
          }}
          placement="bottom-start"
          minWidth={220}
          label="Действия с закладкой"
          onClose={() => setContext(null)}
        >
          <MenuItem
            icon={<ExternalLink size={14} />}
            label="Открыть в этой вкладке"
            onSelect={() => {
              onOpenUrl(context.bm.url);
              setContext(null);
            }}
          />
          <MenuItem
            icon={<Copy size={14} />}
            label="Копировать адрес"
            onSelect={async () => {
              try {
                await navigator.clipboard.writeText(context.bm.url);
                toast.success("Адрес скопирован.");
              } catch (e) {
                toast.error(`Не удалось скопировать: ${e}`);
              }
              setContext(null);
            }}
          />
          <MenuSeparator />
          <MenuItem
            icon={<X size={14} />}
            label="Удалить закладку"
            danger
            onSelect={() => {
              onDelete(context.bm.id);
              setContext(null);
            }}
          />
        </Popover>
      )}
    </div>
  );
};
