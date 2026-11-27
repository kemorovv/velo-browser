import React, { useState } from "react";
import { Search, X } from "lucide-react";

interface FindBarProps {
  onSearch: (query: string) => void;
  onClose: () => void;
}

export const FindBar: React.FC<FindBarProps> = ({ onSearch, onClose }) => {
  const [query, setQuery] = useState("");

  return (
    <form
      className="velo-findbar"
      onSubmit={(e) => {
        e.preventDefault();
        if (query.trim()) onSearch(query.trim());
      }}
    >
      <Search size={14} color="var(--velo-text-secondary)" />
      <input
        autoFocus
        className="velo-input"
        style={{ maxWidth: 280, padding: "4px 10px" }}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          if (e.target.value.trim()) onSearch(e.target.value.trim());
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
        placeholder="Найти на странице..."
      />
      <button type="submit" className="velo-btn-secondary" style={{ padding: "4px 10px" }}>
        Найти
      </button>
      <button type="button" className="velo-icon-btn" onClick={onClose} title="Закрыть поиск">
        <X size={14} />
      </button>
    </form>
  );
};
