import { useEffect } from "react";
import type { DensityMode, ThemeMode } from "../types/browser";

export function useTheme(theme: ThemeMode, density: DensityMode) {
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.density = density;

    const apply = (resolved: "light" | "dark" | "cream" | "black") => {
      root.dataset.theme = resolved;
    };

    if (theme === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      apply(mq.matches ? "dark" : "light");
      const listener = (e: MediaQueryListEvent) => apply(e.matches ? "dark" : "light");
      mq.addEventListener("change", listener);
      return () => mq.removeEventListener("change", listener);
    }

    apply(theme);
    return undefined;
  }, [theme, density]);
}
