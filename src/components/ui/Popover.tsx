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
      // Measure the untransformed layout box. getBoundingClientRect() includes
      // the entrance animation's scale(), which would under-report the height
      // and let the panel drift off-screen at the top edge.
      const rect = panel.getBoundingClientRect();
      const scale = rect.width > 0 ? rect.width / panel.offsetWidth : 1;
      const width = panel.offsetWidth || rect.width / (scale || 1);
      const height = panel.offsetHeight || rect.height / (scale || 1);

      let left: number;
      let top: number;

      if (placement === "cursor") {
        // A context menu opens downward-right of the pointer, then flips to
        // upward-left if it would not fit. This keeps the item under the cursor
        // covered by the menu, which is what users expect from a right click.
        left = anchor.x;
        top = anchor.y;
      } else {
        left = placement === "bottom-end" ? anchor.x + anchor.width - width : anchor.x;
        top = anchor.y + anchor.height + GAP;
      }

      // Vertical: prefer below the anchor; if it overflows, try above; if the
      // menu is taller than the space on either side, pin it inside the viewport.
      if (top + height > window.innerHeight - EDGE) {
        const above = anchor.y - height - GAP;
        top = above >= EDGE ? above : Math.max(EDGE, window.innerHeight - height - EDGE);
      }
      if (top < EDGE) top = EDGE;

      // Horizontal: flip to the left of the pointer if the menu would overflow.
      if (placement === "cursor" && left + width > window.innerWidth - EDGE) {
        left = anchor.x - width;
      }
      left = Math.min(Math.max(EDGE, left), Math.max(EDGE, window.innerWidth - width - EDGE));

      setPos({ top, left });
    };

    // First pass before paint, then again after fonts/layout settle so a late
    // reflow cannot leave the panel mispositioned.
    measure();
    const raf = window.requestAnimationFrame(measure);
    const ro = new ResizeObserver(measure);
    ro.observe(panel);

    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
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

    const onBlur = () => requestClose();

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("blur", onBlur);
    window.addEventListener("resize", requestClose);

    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("resize", requestClose);
    };
  }, [requestClose]);

  // Roving focus across menu items so the whole menu is keyboard-operable.
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const first = panel.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])');
    first?.focus();
  }, []);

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
