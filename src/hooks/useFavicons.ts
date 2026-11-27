import { useEffect, useRef, useState } from "react";
import type { TabInfo } from "../types/browser";
import { api } from "../services/tauriApi";

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

/**
 * Resolves tab favicons into data-URLs, using the local SQLite cache first and
 * falling back to `<origin>/favicon.ico` once per host per session.
 *
 * Nothing here polls: we only look at hosts that are new to us, and negatives are
 * remembered so a site without a favicon is never fetched twice.
 */
export function useFavicons(tabs: TabInfo[]): Record<string, string> {
  const [favicons, setFavicons] = useState<Record<string, string>>({});
  const attempted = useRef<Set<string>>(new Set());

  useEffect(() => {
    const hosts = Array.from(
      new Set(
        tabs
          .filter((t) => !t.isInternal && !t.isPrivate && !t.isLoading)
          .map((t) => hostOf(t.url))
          .filter((h): h is string => Boolean(h))
      )
    ).filter((h) => !attempted.current.has(h));

    if (hosts.length === 0) return;

    let cancelled = false;

    (async () => {
      // 1. Serve whatever the cache already has, instantly.
      let cached: Record<string, string> = {};
      try {
        const rows = await api.getFavicons(hosts);
        cached = Object.fromEntries(rows);
        if (!cancelled && Object.keys(cached).length > 0) {
          setFavicons((prev) => ({ ...prev, ...cached }));
        }
      } catch {
        // Non-fatal: we can still try the network fallback.
      }

      // 2. Fetch the remainder from the site itself.
      const missing = hosts.filter((h) => !cached[h]);
      await Promise.all(
        missing.map(async (host) => {
          attempted.current.add(host);
          try {
            const res = await fetch(`https://${host}/favicon.ico`, {
              mode: "cors",
              credentials: "omit",
              cache: "force-cache",
            });
            if (!res.ok) return;
            const blob = await res.blob();
            // Keep the cache small: skip anything implausibly large.
            if (blob.size > 48 * 1024) return;
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = () => reject(reader.error);
              reader.readAsDataURL(blob);
            });
            if (cancelled) return;
            setFavicons((prev) => ({ ...prev, [host]: dataUrl }));
            api.cacheFavicon(host, dataUrl).catch(() => {});
          } catch {
            // CORS, offline or missing icon: silently fall back to the globe.
          }
        })
      );
    })();

    return () => {
      cancelled = true;
    };
  }, [tabs]);

  return favicons;
}
