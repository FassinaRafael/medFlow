import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  attachFocusContext,
  computeFocusSnapshot,
  createIdleFocusTimer,
  deserializeFocusTimer,
  FOCUS_TIMER_STORAGE_KEY,
  pauseFocusTimer,
  resetFocusTimer,
  selectFocusPreset,
  serializeFocusTimer,
  startFocusTimer,
  type FocusPreset,
  type FocusTimerSnapshot,
  type FocusTimerState,
} from "../lib/focusTimerEngine";
import type { FreeWindowContext } from "../types/domain";

export interface FocusTimerController {
  state: FocusTimerState;
  snapshot: FocusTimerSnapshot;
  start: () => void;
  pause: () => void;
  toggle: () => void;
  reset: () => void;
  selectPreset: (preset: FocusPreset) => void;
  setBlock: (blockId: string | null, blockTitle: string | null) => void;
  attachContext: (context: {
    blockId: string | null;
    blockTitle: string | null;
    semesterId: string | null;
    dateKey: string | null;
    windowContext: FreeWindowContext | null;
  }) => void;
  clear: () => void;
}

function readStoredFocusTimer(): FocusTimerState {
  if (typeof window === "undefined") return createIdleFocusTimer();
  try {
    return deserializeFocusTimer(window.localStorage.getItem(FOCUS_TIMER_STORAGE_KEY));
  } catch {
    return createIdleFocusTimer();
  }
}

function persistFocusTimer(state: FocusTimerState): void {
  if (typeof window === "undefined") return;
  try {
    const snapshot = computeFocusSnapshot(state, Date.now());
    if (!snapshot.hasSession) {
      window.localStorage.removeItem(FOCUS_TIMER_STORAGE_KEY);
    } else {
      window.localStorage.setItem(FOCUS_TIMER_STORAGE_KEY, serializeFocusTimer(state));
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function useFocusTimer(options?: {
  onCountdownComplete?: () => void;
}): FocusTimerController {
  const [state, setState] = useState<FocusTimerState>(readStoredFocusTimer);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const onCompleteRef = useRef(options?.onCountdownComplete);
  onCompleteRef.current = options?.onCountdownComplete;
  const completedNotifiedRef = useRef(false);

  useEffect(() => {
    persistFocusTimer(state);
  }, [state]);

  const isRunning = state.startedAtMs !== null;

  useEffect(() => {
    if (!isRunning) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    const onVisibility = (): void => {
      if (document.visibilityState === "visible") {
        setNowMs(Date.now());
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isRunning]);

  const snapshot = useMemo(() => computeFocusSnapshot(state, nowMs), [state, nowMs]);

  useEffect(() => {
    if (!snapshot.isCompleted) {
      completedNotifiedRef.current = false;
      return;
    }
    if (state.startedAtMs !== null) {
      setState((prev) => pauseFocusTimer(prev, Date.now()));
    }
    if (!completedNotifiedRef.current) {
      completedNotifiedRef.current = true;
      onCompleteRef.current?.();
    }
  }, [snapshot.isCompleted, state.startedAtMs]);

  const start = useCallback(() => {
    const now = Date.now();
    setNowMs(now);
    setState((prev) => startFocusTimer(prev, now));
  }, []);

  const pause = useCallback(() => {
    const now = Date.now();
    setNowMs(now);
    setState((prev) => pauseFocusTimer(prev, now));
  }, []);

  const toggle = useCallback(() => {
    const now = Date.now();
    setNowMs(now);
    setState((prev) => {
      const snap = computeFocusSnapshot(prev, now);
      return snap.isRunning ? pauseFocusTimer(prev, now) : startFocusTimer(prev, now);
    });
  }, []);

  const reset = useCallback(() => {
    setNowMs(Date.now());
    setState((prev) => resetFocusTimer(prev));
  }, []);

  const selectPreset = useCallback((preset: FocusPreset) => {
    setNowMs(Date.now());
    setState((prev) => selectFocusPreset(prev, preset));
  }, []);

  const setBlock = useCallback((blockId: string | null, blockTitle: string | null) => {
    setState((prev) => ({
      ...prev,
      blockId,
      blockTitle,
    }));
  }, []);

  const attachContext = useCallback(
    (context: {
      blockId: string | null;
      blockTitle: string | null;
      semesterId: string | null;
      dateKey: string | null;
      windowContext: FreeWindowContext | null;
    }) => {
      setState((prev) => attachFocusContext(prev, context));
    },
    [],
  );

  const clear = useCallback(() => {
    setNowMs(Date.now());
    setState((prev) => createIdleFocusTimer(prev.preset));
  }, []);

  return useMemo(
    () => ({
      state,
      snapshot,
      start,
      pause,
      toggle,
      reset,
      selectPreset,
      setBlock,
      attachContext,
      clear,
    }),
    [state, snapshot, start, pause, toggle, reset, selectPreset, setBlock, attachContext, clear],
  );
}
