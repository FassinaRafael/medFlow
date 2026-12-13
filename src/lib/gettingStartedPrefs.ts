import { useCallback, useState } from "react";

const GETTING_STARTED_STORAGE_KEY = "medflow_getting_started_v1";

interface GettingStartedPrefs {
  parityConfirmed: boolean;
  dismissed: boolean;
}

const DEFAULT_PREFS: GettingStartedPrefs = { parityConfirmed: false, dismissed: false };

function readPrefs(): GettingStartedPrefs {
  try {
    const raw = window.localStorage.getItem(GETTING_STARTED_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<GettingStartedPrefs>;
    return {
      parityConfirmed: parsed.parityConfirmed === true,
      dismissed: parsed.dismissed === true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function writePrefs(prefs: GettingStartedPrefs): void {
  try {
    window.localStorage.setItem(GETTING_STARTED_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage failures in private browsing modes
  }
}

/** Device-local state of the "Primeiros passos" checklist. */
export function useGettingStartedPrefs() {
  const [prefs, setPrefs] = useState<GettingStartedPrefs>(readPrefs);

  const update = useCallback((patch: Partial<GettingStartedPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      if (next.parityConfirmed === prev.parityConfirmed && next.dismissed === prev.dismissed) {
        return prev;
      }
      writePrefs(next);
      return next;
    });
  }, []);

  const confirmParity = useCallback(() => update({ parityConfirmed: true }), [update]);
  const dismiss = useCallback(() => update({ dismissed: true }), [update]);
  const restore = useCallback(() => update({ dismissed: false }), [update]);

  return { ...prefs, confirmParity, dismiss, restore };
}
