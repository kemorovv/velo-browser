import React, { useEffect, useState } from "react";
import { Search, Trash2 } from "lucide-react";
import type { HistoryEntry } from "../types/browser";
import { api } from "../services/tauriApi";

interface HistoryPageProps {
  onOpenUrl: (url: string) => void;
}

export const HistoryPage: React.FC<HistoryPageProps> = ({ onOpenUrl }) => {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState("day");

  const load = async (q?: string) => {
    const data = await api.getHistory(q, 300);
    setEntries(data);
  };

  useEffect(() => {
    load(query).catch(() => {});
  }, [query]);

  const grouped = entries.reduce<Record<string, HistoryEntry[]>>((acc, item) => {
    const day = item.visitedAt.slice(0, 10);
    if (!acc[day]) acc[day] = [];
    acc[day].push(item);
    return acc;
  }, {});

  return (
    <div className="velo-page-viewport">
      <div className="velo-container">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <h1 style={{ margin: 0, fontSize: 22 }}>История посещений</h1>
          <div style={{ display: "flex", gap: 8 }}>
            <select
              className="velo-input"
              style={{ width: "auto" }}
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            >
              <option value="hour">За последний час</option>
              <option value="day">За последние 24 часа</option>
              <option value="week">За последние 7 дней</option>
              <option value="month">За последние 30 дней</option>
              <option value="all">За всё время</option>
            </select>
            <button
              className="velo-btn-secondary"
              onClick={async () => {
                await api.clearHistory(period);
                load(query);
              }}
            >
              Очистить историю
            </button>
          </div>
        </div>

        <div className="velo-card" style={{ padding: 12, marginBottom: 18, display: "flex", gap: 8, alignItems: "center" }}>
          <Search size={15} color="var(--velo-text-secondary)" />
          <input
            className="velo-address-input"
            placeholder="Поиск по истории..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {Object.keys(grouped).length === 0 ? (
          <div className="velo-card" style={{ color: "var(--velo-text-secondary)" }}>
            История посещений пуста. Приватные вкладки никогда не сохраняются в историю.
          </div>
        ) : (
          Object.entries(grouped).map(([date, list]) => (
            <section key={date} className="velo-card" style={{ marginBottom: 14, padding: 14 }}>
              <h2 style={{ margin: "0 0 10px", fontSize: 13.5, color: "var(--velo-text-secondary)" }}>
                {date}
              </h2>
              {list.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "8px 4px",
                    borderTop: "1px solid var(--velo-border)",
                  }}
                >
                  <button
                    onClick={() => onOpenUrl(item.url)}
                    style={{ textAlign: "left", flex: 1, minWidth: 0 }}
                  >
                    <div style={{ fontWeight: 500 }}>{item.title}</div>
                    <div style={{ fontSize: 12, color: "var(--velo-text-secondary)" }}>{item.url}</div>
                  </button>
                  <button
                    className="velo-icon-btn"
                    title="Удалить запись"
                    onClick={async () => {
                      await api.deleteHistoryEntry(item.id);
                      load(query);
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </section>
          ))
        )}
      </div>
    </div>
  );
};
