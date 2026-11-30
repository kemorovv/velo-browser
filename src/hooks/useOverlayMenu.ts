import { useCallback, useEffect, useRef } from "react";
import { api } from "../services/tauriApi";
import type { MenuEntry } from "../menu/MenuSurface";

/**
 * Opens the native overlay menu and reports the chosen row.
 *
 * Coordinates are client-relative to the browser window, which is the same
 * space as the chrome webview (it sits at the window origin).
 */
export function useOverlayMenu(onSelect: (entryId: string) => void) {
  const requestId = useRef<string>("");
  const handler = useRef(onSelect);
  handler.current = onSelect;

  useEffect(() => {
    const unlisten = api.onMenuSelect(({ requestId: incoming, entryId }) => {
      // Ignore stale selections from a menu that was already replaced.
      if (incoming && requestId.current && incoming !== requestId.current) return;
      handler.current(entryId);
    });
    return () => {
      unlisten.then((u) => u()).catch(() => {});
    };
  }, []);

  const open = useCallback(
    (entries: MenuEntry[], anchor: { left: number; top: number; width?: number }, width = 258) => {
      const id =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : String(Date.now());
      requestId.current = id;
      api
        .showMenu(id, Math.round(anchor.left), Math.round(anchor.top), width, entries)
        .catch(() => {});
    },
    []
  );

  const close = useCallback(() => {
    requestId.current = "";
    api.hideMenu().catch(() => {});
  }, []);

  return { open, close };
}
