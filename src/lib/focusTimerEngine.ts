import type { FreeWindowContext } from "../types/domain";

export const FOCUS_TIMER_STORAGE_KEY = "medflow_focus_timer_v1";

export type FocusPreset = 25 | 50 | 90 | "free";

export interface FocusTimerState {
  preset: FocusPreset;
  accumulatedSeconds: number;
  startedAtMs: number | null;
  blockId: string | null;
  blockTitle: string | null;
  semesterId: string | null;
  dateKey: string | null;
  windowContext: FreeWindowContext | null;
}

export interface FocusTimerSnapshot {
  elapsedSeconds: number;
  displaySeconds: number;
  isRunning: boolean;
  isCompleted: boolean;
  /** True when the timer is running or has accumulated elapsed time. */
  hasSession: boolean;
  /** 0..1 for countdown presets; null for "free" stopwatch. */
  progressRatio: number | null;
}

export function createIdleFocusTimer(preset: FocusPreset = 25): FocusTimerState {
  return {
    preset,
    accumulatedSeconds: 0,
    startedAtMs: null,
    blockId: null,
    blockTitle: null,
    semesterId: null,
    dateKey: null,
    windowContext: null,
  };
}

function targetSecondsForPreset(preset: FocusPreset): number | null {
  return preset === "free" ? null : preset * 60;
}

export function computeFocusSnapshot(
  state: FocusTimerState,
  nowMs: number,
): FocusTimerSnapshot {
  const runningSeconds =
    state.startedAtMs !== null ? Math.max(0, Math.floor((nowMs - state.startedAtMs) / 1000)) : 0;
  const rawElapsed = state.accumulatedSeconds + runningSeconds;
  const target = targetSecondsForPreset(state.preset);

  if (target === null) {
    return {
      elapsedSeconds: rawElapsed,
      displaySeconds: rawElapsed,
      isRunning: state.startedAtMs !== null,
      isCompleted: false,
      hasSession: state.startedAtMs !== null || rawElapsed > 0,
      progressRatio: null,
    };
  }

  const clampedElapsed = Math.min(target, rawElapsed);
  const remaining = Math.max(0, target - clampedElapsed);
  const isCompleted = clampedElapsed >= target;
  return {
    elapsedSeconds: clampedElapsed,
    displaySeconds: remaining,
    isRunning: state.startedAtMs !== null && !isCompleted,
    isCompleted,
    hasSession: state.startedAtMs !== null || clampedElapsed > 0,
    progressRatio: target > 0 ? Math.min(1, clampedElapsed / target) : 0,
  };
}

export function startFocusTimer(state: FocusTimerState, nowMs: number): FocusTimerState {
  const snapshot = computeFocusSnapshot(state, nowMs);
  if (snapshot.isRunning) return state;
  // Restart from 0 when starting again after a completed countdown.
  if (snapshot.isCompleted) {
    return {
      ...state,
      accumulatedSeconds: 0,
      startedAtMs: nowMs,
    };
  }
  return {
    ...state,
    accumulatedSeconds: snapshot.elapsedSeconds,
    startedAtMs: nowMs,
  };
}

export function pauseFocusTimer(state: FocusTimerState, nowMs: number): FocusTimerState {
  if (state.startedAtMs === null) return state;
  const snapshot = computeFocusSnapshot(state, nowMs);
  return {
    ...state,
    accumulatedSeconds: snapshot.elapsedSeconds,
    startedAtMs: null,
  };
}

export function resetFocusTimer(state: FocusTimerState, preset: FocusPreset = state.preset): FocusTimerState {
  return {
    ...state,
    preset,
    accumulatedSeconds: 0,
    startedAtMs: null,
  };
}

export function selectFocusPreset(state: FocusTimerState, preset: FocusPreset): FocusTimerState {
  return resetFocusTimer(state, preset);
}

export function attachFocusContext(
  state: FocusTimerState,
  context: {
    blockId: string | null;
    blockTitle: string | null;
    semesterId: string | null;
    dateKey: string | null;
    windowContext: FreeWindowContext | null;
  },
): FocusTimerState {
  return {
    ...state,
    blockId: context.blockId,
    blockTitle: context.blockTitle,
    semesterId: context.semesterId,
    dateKey: context.dateKey,
    windowContext: context.windowContext,
  };
}

export function formatFocusClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = String(Math.floor(safe / 60)).padStart(2, "0");
  const secs = String(safe % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function isValidPreset(value: unknown): value is FocusPreset {
  return value === 25 || value === 50 || value === 90 || value === "free";
}

function isValidWindowContext(value: unknown): value is FreeWindowContext {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.dayOfWeek === "number" &&
    v.dayOfWeek >= 1 &&
    v.dayOfWeek <= 5 &&
    typeof v.dateKey === "string" &&
    (v.weekParity === "week_a" || v.weekParity === "week_b") &&
    typeof v.startTime === "string" &&
    typeof v.endTime === "string" &&
    typeof v.shiftLabel === "string"
  );
}

export function serializeFocusTimer(state: FocusTimerState): string {
  return JSON.stringify(state);
}

export function deserializeFocusTimer(raw: string | null): FocusTimerState {
  if (!raw) return createIdleFocusTimer();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return createIdleFocusTimer();
    const obj = parsed as Record<string, unknown>;
    const preset: FocusPreset = isValidPreset(obj.preset) ? obj.preset : 25;
    const accumulatedSeconds =
      typeof obj.accumulatedSeconds === "number" &&
      Number.isFinite(obj.accumulatedSeconds) &&
      obj.accumulatedSeconds >= 0
        ? Math.floor(obj.accumulatedSeconds)
        : 0;
    const startedAtMs =
      typeof obj.startedAtMs === "number" && Number.isFinite(obj.startedAtMs) && obj.startedAtMs > 0
        ? obj.startedAtMs
        : null;
    return {
      preset,
      accumulatedSeconds,
      startedAtMs,
      blockId: typeof obj.blockId === "string" && obj.blockId.length > 0 ? obj.blockId : null,
      blockTitle: typeof obj.blockTitle === "string" && obj.blockTitle.length > 0 ? obj.blockTitle : null,
      semesterId: typeof obj.semesterId === "string" && obj.semesterId.length > 0 ? obj.semesterId : null,
      dateKey: typeof obj.dateKey === "string" && obj.dateKey.length > 0 ? obj.dateKey : null,
      windowContext: isValidWindowContext(obj.windowContext) ? obj.windowContext : null,
    };
  } catch {
    return createIdleFocusTimer();
  }
}
