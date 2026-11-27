import React, { useCallback, useEffect, useRef, useState } from "react";
import { Bookmark as BookmarkIcon, Clock, Search, Zap, Globe } from "lucide-react";
import type { Suggestion } from "../types/browser";
import { api } from "../services/tauriApi";

const DEBOUNCE_MS = 90;

/**
 * Fetches omnibox suggestions with a short debounce.
 *
 * Stale responses are discarded via a generation counter: typing "ru" then "rus"
 * can make the first request resolve last, and without this guard the popup
 * would briefly show results for the wrong query.
 */
export function useSuggestions(query: string, enabled: boolean) {
  const [items, setItems] = useState<Suggestion[]>([]);
  const generation = useRef(0);

  useEffect(() => {
    if (!enabled || !query.trim()) {
      setItems([]);
      return;
    }

    const myGeneration = ++generation.current;
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.getSuggestions(query.trim(), 8);
        if (generation.current === myGeneration) setItems(res);
      } catch {
        if (generation.current === myGeneration) setItems([]);
      }
    }, DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [query, enabled]);

  return items;
}

function iconFor(kind: Suggestion["kind"]) {
  switch (kind) {
    case "bookmark":
      return <BookmarkIcon size={14} />;
    case "history":
      return <Clock size={14} />;
    case "quick_access":
      return <Zap size={14} />;
    case "search":
      return <Search size={14} />;
    default:
      return <Globe size={14} />;
  }
}

/** Highlights the first case-insensitive occurrence of `query` inside `text`. */
function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark>{text.slice(idx, idx + q.length)}</mark>
      {text.slice(idx + q.length)}
    </>
  );
}

interface AddressSuggestionsProps {
  items: Suggestion[];
  activeIndex: number;
  query: string;
  onHover: (index: number) => void;
  onPick: (item: Suggestion, openInNewTab: boolean) => void;
}

export const AddressSuggestions: React.FC<AddressSuggestionsProps> = ({
  items,
  activeIndex,
  query,
  onHover,
  onPick,
}) => {
  if (items.length === 0) return null;

  return (
    <div className="velo-suggestions" role="listbox" aria-label="Подсказки адресной строки">
      {items.map((item, index) => (
        <button
          key={`${item.kind}-${item.url}`}
          type="button"
          role="option"
          aria-selected={index === activeIndex}
          className={`velo-suggestion ${index === activeIndex ? "is-active" : ""}`}
          // pointerdown fires before blur, so clicking a row actually registers.
          onPointerDown={(e) => {
            e.preventDefault();
            onPick(item, e.ctrlKey || e.metaKey);
          }}
          onMouseEnter={() => onHover(index)}
        >
          <span className="velo-suggestion-icon">{iconFor(item.kind)}</span>
          <span className="velo-suggestion-title">
            <Highlight text={item.title} query={query} />
          </span>
          {item.host ? <span className="velo-suggestion-host">{item.host}</span> : null}
        </button>
      ))}
    </div>
  );
};

/** Wraps a promise so an input handler can await keyboard-driven picks safely. */
export const noop = () => {};

export function useSuggestionKeynav(
  items: Suggestion[],
  onAccept: (item: Suggestion) => void,
  onDismiss: () => void
) {
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    // Reset the highlight whenever the result set changes underneath us.
    setActiveIndex((prev) => (prev >= items.length ? -1 : prev));
  }, [items]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent): boolean => {
      if (items.length === 0) return false;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => (i + 1) % items.length);
        return true;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => (i <= 0 ? items.length - 1 : i - 1));
        return true;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setActiveIndex(-1);
        onDismiss();
        return true;
      }
      if (e.key === "Enter" && activeIndex >= 0) {
        e.preventDefault();
        onAccept(items[activeIndex]);
        return true;
      }
      return false;
    },
    [items, activeIndex, onAccept, onDismiss]
  );

  return { activeIndex, setActiveIndex, handleKeyDown };
}
