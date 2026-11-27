import React, { useEffect, useState } from "react";
import { FolderPlus, Plus, Trash2, Download, Upload, Search } from "lucide-react";
import type { BookmarkTree } from "../types/browser";
import { api } from "../services/tauriApi";

interface BookmarksPageProps {
  onOpenUrl: (url: string) => void;
  onChanged: () => void;
}

export const BookmarksPage: React.FC<BookmarksPageProps> = ({ onOpenUrl, onChanged }) => {
  const [tree, setTree] = useState<BookmarkTree>({ folders: [], bookmarks: [] });
  const [activeFolder, setActiveFolder] = useState("bar");
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [newFolderName, setNewFolderName] = useState("");
  const [status, setStatus] = useState<string | null>(null);

  const load = async () => {
    const data = await api.getBookmarks();
    setTree(data);
    onChanged();
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const filtered = tree.bookmarks.filter((b) => {
    if (search.trim()) {
      const q = search.toLowerCase();
      return b.title.toLowerCase().includes(q) || b.url.toLowerCase().includes(q);
    }
    return b.folderId === activeFolder;
  });

  const handleExport = async () => {
    const html = await api.exportBookmarksHtml();
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "velo-bookmarks.html";
    link.click();
    setStatus("Закладки экспортированы в HTML.");
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const count = await api.importBookmarksHtml(text, activeFolder);
    setStatus(`Импортировано закладок: ${count}`);
    load();
  };

  return (
    <div className="velo-page-viewport">
      <div className="velo-container">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <h1 style={{ margin: 0, fontSize: 22 }}>Закладки</h1>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="velo-btn-secondary" onClick={handleExport} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Download size={14} /> Экспорт HTML
            </button>
            <label className="velo-btn-secondary" style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
              <Upload size={14} /> Импорт HTML
              <input type="file" accept=".html,.htm" style={{ display: "none" }} onChange={handleImport} />
            </label>
          </div>
        </div>

        {status && (
          <div className="velo-card" style={{ marginBottom: 14, padding: "10px 14px", fontSize: 13 }}>
            {status}
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "230px 1fr", gap: 18 }}>
          <aside className="velo-card" style={{ padding: 14 }}>
            <div style={{ fontWeight: 600, marginBottom: 10, fontSize: 13 }}>Папки</div>
            {tree.folders.map((f) => (
              <div key={f.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                <button
                  onClick={() => setActiveFolder(f.id)}
                  style={{
                    flex: 1,
                    textAlign: "left",
                    padding: "7px 10px",
                    borderRadius: 6,
                    background: activeFolder === f.id ? "var(--velo-surface-secondary)" : "transparent",
                    fontWeight: activeFolder === f.id ? 600 : 400,
                  }}
                >
                  {f.name}
                </button>
                {f.id !== "bar" && f.id !== "other" && (
                  <button
                    className="velo-icon-btn"
                    title="Удалить папку"
                    onClick={async () => {
                      await api.deleteBookmarkFolder(f.id);
                      setActiveFolder("bar");
                      load();
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))}

            <form
              style={{ marginTop: 12, display: "flex", gap: 6 }}
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newFolderName.trim()) return;
                await api.createBookmarkFolder(newFolderName.trim());
                setNewFolderName("");
                load();
              }}
            >
              <input
                className="velo-input"
                style={{ fontSize: 12.5, padding: "6px 8px" }}
                placeholder="Новая папка..."
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
              />
              <button type="submit" className="velo-icon-btn" title="Создать папку">
                <FolderPlus size={15} />
              </button>
            </form>
          </aside>

          <main style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="velo-card" style={{ padding: 14, display: "flex", gap: 8, alignItems: "center" }}>
              <Search size={15} color="var(--velo-text-secondary)" />
              <input
                className="velo-address-input"
                placeholder="Поиск по закладкам..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <form
              className="velo-card"
              style={{ padding: 14, display: "flex", gap: 8 }}
              onSubmit={async (e) => {
                e.preventDefault();
                if (!title.trim() || !url.trim()) return;
                const fullUrl = url.startsWith("http") ? url.trim() : `https://${url.trim()}`;
                await api.addBookmark(activeFolder, title.trim(), fullUrl);
                setTitle("");
                setUrl("");
                load();
              }}
            >
              <input className="velo-input" placeholder="Название" value={title} onChange={(e) => setTitle(e.target.value)} />
              <input className="velo-input" placeholder="https://example.com" value={url} onChange={(e) => setUrl(e.target.value)} />
              <button type="submit" className="velo-btn-primary" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <Plus size={14} /> Добавить
              </button>
            </form>

            <div className="velo-card" style={{ padding: 8 }}>
              {filtered.length === 0 ? (
                <div style={{ padding: 16, color: "var(--velo-text-secondary)", fontSize: 13 }}>
                  В этой папке пока нет закладок.
                </div>
              ) : (
                filtered.map((bm) => (
                  <div
                    key={bm.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "10px 12px",
                      borderBottom: "1px solid var(--velo-border)",
                    }}
                  >
                    <button
                      onClick={() => onOpenUrl(bm.url)}
                      style={{ textAlign: "left", flex: 1, minWidth: 0 }}
                    >
                      <div style={{ fontWeight: 500 }}>{bm.title}</div>
                      <div style={{ fontSize: 12, color: "var(--velo-text-secondary)", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {bm.url}
                      </div>
                    </button>
                    <button
                      className="velo-icon-btn"
                      title="Удалить закладку"
                      onClick={async () => {
                        await api.deleteBookmark(bm.id);
                        load();
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
};
