import { useEffect, useState } from "react";
import { msUntilNextBoundary } from "../lib/dateUtils";

/**
 * Current time, refreshed on each wall-clock boundary of `intervalMs` (default: every full minute,
 * so displayed times flip with the clock) and when the tab regains focus.
 */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timeoutId: number | undefined;
    const schedule = () => {
      timeoutId = window.setTimeout(() => {
        setNow(new Date());
        schedule();
      }, msUntilNextBoundary(new Date(), intervalMs));
    };
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      setNow(new Date());
      // Timers are throttled in the background: re-anchor to the clock on resume.
      window.clearTimeout(timeoutId);
      schedule();
    };
    schedule();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timeoutId);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [intervalMs]);

  return now;
}
