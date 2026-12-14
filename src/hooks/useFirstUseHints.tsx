import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import {
  FIRST_USE_HINTS_STORAGE_KEY,
  parseSeenHints,
  serializeSeenHints,
  type FirstUseHintId,
} from "../lib/firstUseHints";

function readSeen(): Set<FirstUseHintId> {
  try {
    return parseSeenHints(window.localStorage.getItem(FIRST_USE_HINTS_STORAGE_KEY));
  } catch {
    return new Set();
  }
}

function writeSeen(seen: ReadonlySet<FirstUseHintId>): void {
  try {
    window.localStorage.setItem(FIRST_USE_HINTS_STORAGE_KEY, serializeSeenHints(seen));
  } catch {
    // Ignore storage failures in private browsing modes
  }
}

export interface FirstUseHintsState {
  seen: ReadonlySet<FirstUseHintId>;
  markSeen: (id: FirstUseHintId) => void;
  /** "Rever dicas": every hint can show again. */
  resetHints: () => void;
}

/** Device-local list of first-use hints already seen. Owned by App. */
export function useFirstUseHintsState(): FirstUseHintsState {
  const [seen, setSeen] = useState<Set<FirstUseHintId>>(readSeen);

  const markSeen = useCallback((id: FirstUseHintId) => {
    setSeen((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev).add(id);
      writeSeen(next);
      return next;
    });
  }, []);

  const resetHints = useCallback(() => {
    setSeen((prev) => {
      if (prev.size === 0) return prev;
      const next = new Set<FirstUseHintId>();
      writeSeen(next);
      return next;
    });
  }, []);

  return { seen, markSeen, resetHints };
}

interface FirstUseHintsContextValue extends FirstUseHintsState {
  /** True while the welcome tour is open: no hint shows. */
  suppressed: boolean;
  /** True while the floating focus bar hint is on screen: screen hints wait. */
  overlayHintActive: boolean;
}

const FirstUseHintsContext = createContext<FirstUseHintsContextValue | null>(null);

interface FirstUseHintsProviderProps {
  state: FirstUseHintsState;
  suppressed: boolean;
  overlayHintActive: boolean;
  children: ReactNode;
}

export function FirstUseHintsProvider({
  state,
  suppressed,
  overlayHintActive,
  children,
}: FirstUseHintsProviderProps) {
  const { seen, markSeen, resetHints } = state;
  const value = useMemo(
    () => ({ seen, markSeen, resetHints, suppressed, overlayHintActive }),
    [seen, markSeen, resetHints, suppressed, overlayHintActive],
  );
  return <FirstUseHintsContext.Provider value={value}>{children}</FirstUseHintsContext.Provider>;
}

/** Null outside the provider (hints then never show). */
export function useFirstUseHints(): FirstUseHintsContextValue | null {
  return useContext(FirstUseHintsContext);
}
