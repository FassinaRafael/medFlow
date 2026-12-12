import { useRef } from "react";

/**
 * Keeps the last non-null value so a closing panel can keep rendering
 * its content while the exit animation runs.
 */
export function useRetainedValue<T>(value: T | null | undefined): T | null {
  const ref = useRef<T | null>(value ?? null);
  if (value !== null && value !== undefined) {
    ref.current = value;
  }
  return ref.current;
}
