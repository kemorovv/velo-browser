import React, { useEffect, useState } from "react";
import { FolderOpen, File, Trash2, XCircle } from "lucide-react";
import type { DownloadItem } from "../types/browser";
import { api } from "../services/tauriApi";

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "Размер неизвестен";
  const units = ["Б", "КБ", "МБ", "ГБ"];
  let val = bytes;
  let i = 0;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i++;
  }
  return `${val.toFixed(1)} ${units[i]}`;
}

const STATUS_LABELS: Record<DownloadItem["status"], string> = {
  in_progress: "Загружается...",
  completed: "Завершено",
  failed: "Ошибка загрузки",
  cancelled: "Отменено",
};

export const DownloadsPage: React.FC = () => {
  const [items, setItems] = useState<DownloadItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const data = await api.getDownloads();
    setItems(data);
  };

  useEffect(() => {
    load().catch(() => {});
    const unlistenPromise = api.onDownloadsUpdated(() => {
      load().catch(() => {});
    });
    return () => {
      unlistenPromise.then((u) => u()).catch(() => {});
    };
  }, []);

  return (
    <div className="velo-page-viewport">
      <div className="velo-container">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <h1 style={{ margin: 0, fontSize: 22 }}>Загрузки</h1>
          <button
            className="velo-btn-secondary"
            onClick={async () => {
              await api.clearDownloads();
              load();
            }}
          >
            Очистить завершённые
          </button>
        </div>

        {error && (
          <div className="velo-card" style={{ marginBottom: 14, color: "var(--velo-danger)" }}>
            {error}
          </div>
        )}

        {items.length === 0 ? (
          <div className="velo-card" style={{ color: "var(--velo-text-secondary)" }}>
            Загрузок пока нет. Все файлы, скачанные через WebView2, отображаются здесь.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {items.map((dl) => (
              <div key={dl.id} className="velo-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 600 }}>{dl.filename}</div>
                  <div style={{ fontSize: 12, color: "var(--velo-text-secondary)" }}>
                    {STATUS_LABELS[dl.status]} · {formatBytes(dl.totalBytes)} · {dl.savePath}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  {dl.status === "completed" && (
                    <button
                      className="velo-icon-btn"
                      title="Открыть файл"
                      onClick={() => api.openDownloadFile(dl.savePath).catch((e) => setError(String(e)))}
                    >
                      <File size={15} />
                    </button>
                  )}
                  <button
                    className="velo-icon-btn"
                    title="Показать в папке"
                    onClick={() => api.openDownloadFolder(dl.savePath).catch((e) => setError(String(e)))}
                  >
                    <FolderOpen size={15} />
                  </button>
                  {dl.status === "in_progress" && (
                    <button
                      className="velo-icon-btn"
                      title="Отменить"
                      onClick={async () => {
                        await api.cancelDownload(dl.id);
                        load();
                      }}
                    >
                      <XCircle size={15} />
                    </button>
                  )}
                  <button
                    className="velo-icon-btn"
                    title="Удалить из списка"
                    onClick={async () => {
                      await api.removeDownload(dl.id);
                      load();
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
