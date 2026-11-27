import React, { useEffect, useState } from "react";
import { FolderOpen, File, Trash2, XCircle, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import type { DownloadItem } from "../types/browser";
import { api } from "../services/tauriApi";

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "размер неизвестен";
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
  in_progress: "Загружается",
  completed: "Завершено",
  failed: "Ошибка загрузки",
  cancelled: "Отменено",
};

const StatusIcon: React.FC<{ status: DownloadItem["status"] }> = ({ status }) => {
  switch (status) {
    case "completed":
      return <CheckCircle2 size={16} color="#16A34A" />;
    case "failed":
      return <AlertCircle size={16} color="var(--velo-danger)" />;
    case "cancelled":
      return <XCircle size={16} color="var(--velo-text-secondary)" />;
    default:
      return <Loader2 size={16} color="var(--velo-accent)" className="velo-icon-spin" />;
  }
};

export const DownloadsPage: React.FC = () => {
  const [items, setItems] = useState<DownloadItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setItems(await api.getDownloads());
    } catch (e) {
      setError(String(e));
    }
  };

  useEffect(() => {
    load();
    const unlistenPromise = api.onDownloadsUpdated(() => load());
    return () => {
      unlistenPromise.then((u) => u()).catch(() => {});
    };
  }, []);

  return (
    <div className="velo-page-viewport velo-page-enter">
      <div className="velo-container">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 20,
          }}
        >
          <h1 style={{ margin: 0, fontSize: 22 }}>Загрузки</h1>
          <button
            className="velo-btn-secondary"
            disabled={items.length === 0}
            onClick={async () => {
              await api.clearDownloads();
              load();
            }}
          >
            Очистить завершённые
          </button>
        </div>

        {error && (
          <div className="velo-card" style={{ marginBottom: 14, color: "var(--velo-danger)", fontSize: 13 }}>
            {error}
          </div>
        )}

        {items.length === 0 ? (
          <div className="velo-card" style={{ color: "var(--velo-text-secondary)", fontSize: 13 }}>
            Загрузок пока нет. Все файлы, скачанные через WebView2, отображаются здесь.
          </div>
        ) : (
          <div className="velo-stagger" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {items.map((dl) => {
              const known = Boolean(dl.totalBytes && dl.totalBytes > 0);
              const ratio = known
                ? Math.min(1, dl.receivedBytes / Math.max(1, dl.totalBytes as number))
                : 0;
              const inProgress = dl.status === "in_progress";

              return (
                <div key={dl.id} className="velo-card">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, fontSize: 13.5 }}>
                        <StatusIcon status={dl.status} />
                        <span
                          style={{
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {dl.filename}
                        </span>
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--velo-text-secondary)",
                          marginTop: 3,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {STATUS_LABELS[dl.status]}
                        {known ? ` · ${formatBytes(dl.receivedBytes)} из ${formatBytes(dl.totalBytes)}` : ""}
                        {!known && inProgress ? " · размер уточняется" : ""}
                        {dl.savePath ? ` · ${dl.savePath}` : ""}
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: 4 }}>
                      {dl.status === "completed" && (
                        <button
                          className="velo-icon-btn"
                          title="Открыть файл"
                          onClick={() =>
                            api.openDownloadFile(dl.savePath).catch((e) => setError(String(e)))
                          }
                        >
                          <File size={15} />
                        </button>
                      )}
                      <button
                        className="velo-icon-btn"
                        title="Показать в папке"
                        onClick={() =>
                          api.openDownloadFolder(dl.savePath).catch((e) => setError(String(e)))
                        }
                      >
                        <FolderOpen size={15} />
                      </button>
                      {inProgress && (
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

                  {inProgress && (
                    <div className="velo-dl-bar">
                      <div
                        className={`velo-dl-bar-fill ${known ? "" : "is-indeterminate"}`}
                        style={known ? { transform: `scaleX(${Math.max(0.02, ratio)})` } : undefined}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
