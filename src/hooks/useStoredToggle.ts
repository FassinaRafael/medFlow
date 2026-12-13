import { useCallback, useState } from "react";

/**
 * Boolean preference persisted in localStorage, on by default. Stored as
 * `onValue` / `offValue` so existing keys keep their historical values.
 */
export function useStoredToggle(
  storageKey: string,
  offValue: string,
  onValue: string,
): [boolean, () => void] {
  const [value, setValue] = useState(() => {
    try {
      return window.localStorage.getItem(storageKey) !== offValue;
    } catch {
      return true;
    }
  });

  const toggle = useCallback(() => {
    setValue((on) => {
      try {
        window.localStorage.setItem(storageKey, on ? offValue : onValue);
      } catch {
        // Ignore storage errors in restricted contexts
      }
      return !on;
    });
  }, [storageKey, offValue, onValue]);

  return [value, toggle];
}
