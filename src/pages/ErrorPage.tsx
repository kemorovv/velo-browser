import React from "react";
import { AlertTriangle, RotateCw, Home } from "lucide-react";

interface ErrorPageProps {
  url: string;
  message: string;
  onRetry: () => void;
  onHome: () => void;
}

export const ErrorPage: React.FC<ErrorPageProps> = ({ url, message, onRetry, onHome }) => (
  <div className="velo-page-viewport">
    <div className="velo-container" style={{ maxWidth: 560, marginTop: 48 }}>
      <div className="velo-card" style={{ padding: 28 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
          <AlertTriangle size={26} color="var(--velo-accent)" />
          <h1 style={{ margin: 0, fontSize: 20 }}>Не удалось открыть страницу</h1>
        </div>
        <p style={{ color: "var(--velo-text-secondary)", marginBottom: 12 }}>{message}</p>
        <div
          style={{
            padding: "8px 12px",
            borderRadius: 8,
            background: "var(--velo-bg)",
            fontSize: 12.5,
            wordBreak: "break-all",
            marginBottom: 20,
          }}
        >
          {url}
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button className="velo-btn-primary" onClick={onRetry} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <RotateCw size={14} /> Повторить
          </button>
          <button className="velo-btn-secondary" onClick={onHome} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Home size={14} /> Стартовая страница
          </button>
        </div>
      </div>
    </div>
  </div>
);
