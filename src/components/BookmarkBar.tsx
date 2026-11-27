import React from "react";
import { Globe } from "lucide-react";
import type { Bookmark } from "../types/browser";

interface BookmarkBarProps {
  bookmarks: Bookmark[];
  onOpenUrl: (url: string) => void;
}

export const BookmarkBar: React.FC<BookmarkBarProps> = ({ bookmarks, onOpenUrl }) => {
  const barItems = bookmarks.filter((b) => b.folderId === "bar");
  if (barItems.length === 0) return null;

  return (
    <div className="velo-bookmark-bar" aria-label="Панель закладок">
      {barItems.map((bm) => (
        <button
          key={bm.id}
          className="velo-bm-chip"
          onClick={() => onOpenUrl(bm.url)}
          title={bm.url}
        >
          <Globe size={12} />
          <span>{bm.title}</span>
        </button>
      ))}
    </div>
  );
};
