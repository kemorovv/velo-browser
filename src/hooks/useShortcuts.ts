import { useEffect } from "react";

interface ShortcutHandlers {
  onNewTab: () => void;
  onCloseTab: () => void;
  onRestoreTab: () => void;
  onFocusAddress: () => void;
  onReload: () => void;
  onBookmarkPage: () => void;
  onOpenHistory: () => void;
  onOpenDownloads: () => void;
  onOpenPasswords: () => void;
  onToggleFind: () => void;
  onNextTab: () => void;
  onPrevTab: () => void;
  onBack: () => void;
  onForward: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onToggleFullscreen: () => void;
}

export function useShortcuts(handlers: ShortcutHandlers) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if (e.key === "F11") {
        e.preventDefault();
        handlers.onToggleFullscreen();
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.key === "ArrowLeft" && !inEditable) {
          e.preventDefault();
          handlers.onBack();
        } else if (e.key === "ArrowRight" && !inEditable) {
          e.preventDefault();
          handlers.onForward();
        }
        return;
      }

      if (!(e.ctrlKey || e.metaKey)) return;

      const key = e.key.toLowerCase();
      if (key === "t" && e.shiftKey) {
        e.preventDefault();
        handlers.onRestoreTab();
      } else if (key === "t") {
        e.preventDefault();
        handlers.onNewTab();
      } else if (key === "w") {
        e.preventDefault();
        handlers.onCloseTab();
      } else if (key === "l") {
        e.preventDefault();
        handlers.onFocusAddress();
      } else if (key === "r") {
        e.preventDefault();
        handlers.onReload();
      } else if (key === "d") {
        e.preventDefault();
        handlers.onBookmarkPage();
      } else if (key === "h") {
        e.preventDefault();
        handlers.onOpenHistory();
      } else if (key === "j") {
        e.preventDefault();
        handlers.onOpenDownloads();
      } else if (key === "p" && e.shiftKey) {
        e.preventDefault();
        handlers.onOpenPasswords();
      } else if (key === "f") {
        e.preventDefault();
        handlers.onToggleFind();
      } else if (e.key === "Tab") {
        e.preventDefault();
        if (e.shiftKey) handlers.onPrevTab();
        else handlers.onNextTab();
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        handlers.onZoomIn();
      } else if (e.key === "-") {
        e.preventDefault();
        handlers.onZoomOut();
      } else if (e.key === "0") {
        e.preventDefault();
        handlers.onZoomReset();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handlers]);
}
