import { useSyncExternalStore } from "react";

function getMatch(query: string): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(query).matches;
}

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return () => undefined;
      }
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => getMatch(query),
    () => false,
  );
}

/** Matches Tailwind's `lg` breakpoint (64rem). */
export const DESKTOP_QUERY = "(min-width: 64rem)";

export function useIsDesktop(): boolean {
  return useMediaQuery(DESKTOP_QUERY);
}
