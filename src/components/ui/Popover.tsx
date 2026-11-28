import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Placement = "bottom-end" | "bottom-start" | "cursor";

interface PopoverProps {
  /** Anchor rectangle in viewport coordinates. For `cursor`, the click position. */
  anchor: { x: number; y: number; width: number; height: number };
  placement?: Placement;
  onClose: () => void;
  children: React.ReactNode;
  /** Minimum width in px. */
  minWidth?: number;
  label?: string;
}

const GAP = 6;
const EDGE = 8;

/**
 * Floating panel rendered in a portal with a real open/close lifecycle.
 *
 * Why a portal: the toolbar and tab strip live inside overflow containers, so an
 * absolutely positioned dropdown gets clipped or jumps when the anchor reflows.
 * Rendering into `document.body` and positioning from the measured anchor rect
 * keeps the panel stable regardless of layout.
 *
 * Closes on Escape, on pointer-down outside, and on window blur/resize.
 */
export const Popover: React.FC<PopoverProps> = ({
  anchor,
  placement = "bottom-end",
  onClose,
  children,
  minWidth = 220,
  label,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [closing, setClosing] = useState(false);

  const requestClose = useCallback(() => {
    setClosing((already) => {
      if (already) return already;
      // Let the exit animation run, then unmount. Guarded so a double close
      // (Escape followed by pointerdown) does not restart the animation.
      window.setTimeout(onClose, 120);
      return true;
    });
  }, [onClose]);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    const measure = () => {
      const viewport = window.visualViewport;
      const viewportLeft = viewport?.offsetLeft ?? 0;
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportWidth = viewport?.width ?? window.innerWidth;
      const viewportHeight = viewport?.height ?? window.innerHeight;
      const panelWidth = panel.offsetWidth;
      const panelHeight = panel.offsetHeight;
      const rightEdge = viewportLeft + viewportWidth - EDGE;
      const bottomEdge = viewportTop + viewportHeight - EDGE;

      let left = placement === "bottom-end"
        ? anchor.x + anchor.width - panelWidth
        : anchor.x;
      let top = placement === "cursor"
        ? anchor.y + GAP
        : anchor.y + anchor.height + GAP;

      // Prefer below the anchor, then above it. If neither side has enough
      // room, clamp the whole panel inside the visible viewport and let its
      // own max-height/scroll handle a very small window.
      if (top + panelHeight > bottomEdge) {
        const above = (placement === "cursor" ? anchor.y : anchor.y) - panelHeight - GAP;
        top = above >= viewportTop + EDGE ? above : bottomEdge - panelHeight;
      }
      top = Math.max(viewportTop + EDGE, Math.min(top, bottomEdge - panelHeight));

      if (placement === "cursor" && left + panelWidth > rightEdge) {
        left = anchor.x - panelWidth - GAP;
      }
      left = Math.max(viewportLeft + EDGE, Math.min(left, rightEdge - panelWidth));

      setPos({ top, left });
    };

    measure();
    const raf = window.requestAnimationFrame(measure);
    const ro = new ResizeObserver(measure);
    ro.observe(panel);
    const vv = window.visualViewport;
    vv?.addEventListener("resize", measure);
    vv?.addEventListener("scroll", measure);
    window.addEventListener("scroll", measure, true);

    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
      vv?.removeEventListener("resize", measure);
      vv?.removeEventListener("scroll", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [anchor.x, anchor.y, anchor.width, anchor.height, placement]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        requestClose();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (panelRef.current && target && panelRef.current.contains(target)) return;
      requestClose();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") requestClose();
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [requestClose]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const panel = panelRef.current;
    if (!panel) return;
    const items = Array.from(
      panel.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])')
    );
    if (items.length === 0) return;
    const active = document.activeElement as HTMLElement | null;
    const index = active ? items.indexOf(active) : -1;

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        items[(index + 1) % items.length]?.focus();
        break;
      case "ArrowUp":
        e.preventDefault();
        items[(index - 1 + items.length) % items.length]?.focus();
        break;
      case "Home":
        e.preventDefault();
        items[0]?.focus();
        break;
      case "End":
        e.preventDefault();
        items[items.length - 1]?.focus();
        break;
      default:
        break;
    }
  };

  return createPortal(
    <div
      ref={panelRef}
      role="menu"
      aria-label={label}
      className={`velo-popover ${closing ? "is-closing" : ""}`}
      onKeyDown={handleKeyDown}
      style={{
        top: pos?.top ?? -9999,
        left: pos?.left ?? -9999,
        minWidth,
        // A context menu with many commands must scroll within the window.
        maxHeight: "calc(100dvh - 16px)",
        overflowY: "auto",
        overscrollBehavior: "contain",
        // Hide until measured so the panel never flashes in the wrong place.
        visibility: pos ? "visible" : "hidden",
      }}
    >
      {children}
    </div>,
    document.body
  );
};

export interface MenuItemProps {
  icon?: React.ReactNode;
  label: string;
  hint?: string;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export const MenuItem: React.FC<MenuItemProps> = ({
  icon,
  label,
  hint,
  danger,
  disabled,
  onSelect,
}) => (
  <button
    type="button"
    role="menuitem"
    className={`velo-menu-item ${danger ? "is-danger" : ""}`}
    disabled={disabled}
    onClick={(e) => {
      e.stopPropagation();
      onSelect();
    }}
  >
    <span className="velo-menu-item-label">
      {icon}
      {label}
    </span>
    {hint ? <span className="velo-shortcut-hint">{hint}</span> : null}
  </button>
);

export const MenuSeparator: React.FC = () => <div className="velo-menu-sep" role="separator" />;
