import React, { useEffect, useRef, useState } from "react";
import { Search, Plus, Trash2, Settings, Clock, TrendingUp, Shield, KeyRound } from "lucide-react";
import type { HistoryEntry, QuickAccessItem } from "../types/browser";
import { api } from "../services/tauriApi";
import veloIcon from "../assets/velo-icon.png";
import {
  AddressSuggestions,
  useSuggestions,
  useSuggestionKeynav,
} from "../components/AddressSuggestions";

interface NewTabPageProps {
  isPrivate: boolean;
  onNavigate: (input: string) => void;
  onOpenSettings: () => void;
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 6) return "Доброй ночи";
  if (h < 12) return "Доброе утро";
  if (h < 18) return "Добрый день";
  return "Добрый вечер";
}

export const NewTabPage: React.FC<NewTabPageProps> = ({
  isPrivate,
  onNavigate,
  onOpenSettings,
}) => {
  const [query, setQuery] = useState("");
  const [quickItems, setQuickItems] = useState<QuickAccessItem[]>([]);
  const [frequent, setFrequent] = useState<HistoryEntry[]>([]);
  const [recent, setRecent] = useState<HistoryEntry[]>([]);
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const suggestions = useSuggestions(query, editing);

  const acceptSuggestion = (item: { url: string }) => {
    setEditing(false);
    setQuery("");
    onNavigate(item.url);
  };

  const { activeIndex, setActiveIndex, handleKeyDown } = useSuggestionKeynav(
    suggestions,
    acceptSuggestion,
    () => setEditing(false)
  );

  const loadData = async () => {
    try {
      const [qa, freq, rec] = await Promise.all([
        api.getQuickAccess(),
        api.getFrequentlyVisited(6),
        api.getHistory(undefined, 6),
      ]);
      setQuickItems(qa);
      setFrequent(freq);
      setRecent(rec);
    } catch {
      // Offline / browser preview fallback
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const todayFormatted = new Intl.DateTimeFormat("ru-RU", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());

  const handleAddQuick = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newUrl.trim()) return;
    const normalized = newUrl.startsWith("http") ? newUrl.trim() : `https://${newUrl.trim()}`;
    await api.saveQuickAccess(null, newTitle.trim(), normalized);
    setNewTitle("");
    setNewUrl("");
    setAdding(false);
    loadData();
  };

  return (
    <div className="velo-page-viewport velo-page-enter">
      <div className="velo-container" style={{ maxWidth: 820 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 32 }}>
          <div>
            <div style={{ fontSize: 13, color: "var(--velo-text-secondary)", textTransform: "capitalize" }}>
              {todayFormatted}
            </div>
            <div style={{ fontSize: 18, fontWeight: 600 }}>{getGreeting()}</div>
          </div>
          <button className="velo-btn-secondary" onClick={onOpenSettings} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Settings size={15} /> Настройки
          </button>
        </div>
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <img
            src={veloIcon}
            alt="VELO"
            style={{ width: 68, height: 68, borderRadius: 16, marginBottom: 12, boxShadow: "var(--velo-shadow-md)" }}
          />
          <h1 style={{ margin: "0 0 6px", fontSize: 28, letterSpacing: "0.18em", fontWeight: 700 }}>
            VELO
          </h1>
          <p style={{ margin: 0, color: "var(--velo-text-secondary)", fontSize: 13.5 }}>
            {isPrivate
              ? "Приватный режим — история и cookies не сохраняются после закрытия"
              : "Быстрый. Плавный. Сфокусированный."}
          </p>
        </div>

        {isPrivate && (
          <div
            className="velo-card"
            style={{
              marginBottom: 24,
              display: "flex",
              alignItems: "center",
              gap: 12,
              borderColor: "var(--velo-accent)",
            }}
          >
            <Shield size={20} color="var(--velo-accent)" />
            <div style={{ fontSize: 13 }}>
              Эта вкладка использует изолированный временный профиль WebView2. Временные данные
              удаляются автоматически при завершении работы VELO.
            </div>
          </div>
        )}

        <div style={{ position: "relative", marginBottom: 32 }}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (query.trim()) {
                setEditing(false);
                onNavigate(query.trim());
              }
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "10px 16px",
              background: "var(--velo-surface)",
              border: "1px solid var(--velo-border)",
              borderRadius: 14,
              boxShadow: "var(--velo-shadow-sm)",
            }}
          >
            <Search size={18} color="var(--velo-text-secondary)" />
            <input
              ref={inputRef}
              className="velo-address-input"
              style={{ fontSize: 15 }}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setEditing(true);
              }}
              onFocus={() => setEditing(true)}
              onBlur={() => window.setTimeout(() => setEditing(false), 120)}
              onKeyDown={(e) => {
                if (handleKeyDown(e)) return;
                if (e.key === "Escape") setEditing(false);
              }}
              placeholder="Поиск в интернете или ввод адреса сайта..."
              aria-autocomplete="list"
            />
            <button type="submit" className="velo-btn-primary">
              Перейти
            </button>
          </form>

          {editing && (
            <AddressSuggestions
              items={suggestions}
              activeIndex={activeIndex}
              query={query}
              onHover={setActiveIndex}
              onPick={(item) => acceptSuggestion(item)}
            />
          )}
        </div>

        {/* Quick access */}
        <section style={{ marginBottom: 28 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Быстрый доступ</h2>
            <button
              className="velo-btn-secondary"
              style={{ padding: "5px 10px", fontSize: 12, display: "inline-flex", alignItems: "center", gap: 4 }}
              onClick={() => setAdding((v) => !v)}
            >
              <Plus size={13} /> Добавить сайт
            </button>
          </div>

          {adding && (
            <form onSubmit={handleAddQuick} className="velo-card" style={{ marginBottom: 14, display: "flex", gap: 8 }}>
              <input
                className="velo-input"
                placeholder="Название (например, Habr)"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
              <input
                className="velo-input"
                placeholder="https://habr.com"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
              />
              <button type="submit" className="velo-btn-primary">Сохранить</button>
            </form>
          )}

          <div className="velo-stagger" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 12 }}>
            {quickItems.map((item) => (
              <div
                key={item.id}
                className="velo-card"
                style={{ padding: 14, cursor: "pointer", position: "relative" }}
                onClick={() => onNavigate(item.url)}
              >
                <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {item.title}
                </div>
                <div style={{ fontSize: 11.5, color: "var(--velo-text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {item.url.replace(/^https?:\/\//, "")}
                </div>
                <button
                  className="velo-icon-btn"
                  style={{ position: "absolute", top: 6, right: 6, width: 24, height: 24 }}
                  title="Удалить ярлык"
                  onClick={async (e) => {
                    e.stopPropagation();
                    await api.deleteQuickAccess(item.id);
                    loadData();
                  }}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        </section>

        {!isPrivate && (frequent.length > 0 || recent.length > 0) && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <section className="velo-card">
              <h3 style={{ margin: "0 0 12px", fontSize: 13.5, display: "flex", alignItems: "center", gap: 6 }}>
                <TrendingUp size={15} color="var(--velo-accent)" /> Часто посещаемые
              </h3>
              {frequent.length === 0 ? (
                <div style={{ fontSize: 12.5, color: "var(--velo-text-secondary)" }}>Пока нет записей</div>
              ) : (
                frequent.map((h) => (
                  <button
                    key={h.id}
                    onClick={() => onNavigate(h.url)}
                    style={{
                      display: "block",
                      width: "100%",
                      textAlign: "left",
                      padding: "6px 8px",
                      borderRadius: 6,
                      fontSize: 13,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {h.title}
                  </button>
                ))
              )}
            </section>

            <section className="velo-card">
              <h3 style={{ margin: "0 0 12px", fontSize: 13.5, display: "flex", alignItems: "center", gap: 6 }}>
                <Clock size={15} color="var(--velo-accent)" /> Недавние сайты
              </h3>
              {recent.length === 0 ? (
                <div style={{ fontSize: 12.5, color: "var(--velo-text-secondary)" }}>Пока нет записей</div>
              ) : (
                recent.map((h) => (
                  <button
                    key={h.id}
                    onClick={() => onNavigate(h.url)}
                    style={{
                      display: "block",
                      width: "100%",
                      textAlign: "left",
                      padding: "6px 8px",
                      borderRadius: 6,
                      fontSize: 13,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {h.title}
                  </button>
                ))
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
