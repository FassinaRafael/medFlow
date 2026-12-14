import { describe, expect, it } from "vitest";
import {
  attachFocusContext,
  computeFocusSnapshot,
  createIdleFocusTimer,
  deserializeFocusTimer,
  formatFocusClock,
  pauseFocusTimer,
  resetFocusTimer,
  selectFocusPreset,
  serializeFocusTimer,
  startFocusTimer,
} from "../focusTimerEngine";

describe("focusTimerEngine", () => {
  it("tracks wall-clock countdown and clamps at completion", () => {
    const base = createIdleFocusTimer(25);
    const t0 = 1_700_000_000_000;
    const running = startFocusTimer(base, t0);

    const mid = computeFocusSnapshot(running, t0 + 90_000);
    expect(mid).toEqual({
      elapsedSeconds: 90,
      displaySeconds: 25 * 60 - 90,
      isRunning: true,
      isCompleted: false,
      hasSession: true,
      progressRatio: 90 / (25 * 60),
    });

    const done = computeFocusSnapshot(running, t0 + 30 * 60 * 1000);
    expect(done.elapsedSeconds).toBe(25 * 60);
    expect(done.displaySeconds).toBe(0);
    expect(done.isRunning).toBe(false);
    expect(done.isCompleted).toBe(true);
    expect(done.progressRatio).toBe(1);
  });

  it("accumulates across pause and resume without losing seconds", () => {
    const t0 = 1_700_000_000_000;
    let state = startFocusTimer(createIdleFocusTimer(50), t0);
    state = pauseFocusTimer(state, t0 + 125_000);
    expect(computeFocusSnapshot(state, t0 + 500_000)).toMatchObject({
      elapsedSeconds: 125,
      displaySeconds: 50 * 60 - 125,
      isRunning: false,
      hasSession: true,
    });

    state = startFocusTimer(state, t0 + 600_000);
    expect(computeFocusSnapshot(state, t0 + 615_000)).toMatchObject({
      elapsedSeconds: 140,
      displaySeconds: 50 * 60 - 140,
      isRunning: true,
    });
  });

  it("supports progressive stopwatch in free preset", () => {
    const t0 = 1_700_000_000_000;
    const running = startFocusTimer(createIdleFocusTimer("free"), t0);
    const snap = computeFocusSnapshot(running, t0 + 62_000);
    expect(snap).toEqual({
      elapsedSeconds: 62,
      displaySeconds: 62,
      isRunning: true,
      isCompleted: false,
      hasSession: true,
      progressRatio: null,
    });
    expect(formatFocusClock(snap.displaySeconds)).toBe("01:02");
  });

  it("restarts from zero when starting after completion and resets on preset change", () => {
    const t0 = 1_700_000_000_000;
    const completed = startFocusTimer(createIdleFocusTimer(25), t0);
    const restarted = startFocusTimer(completed, t0 + 25 * 60 * 1000 + 5000);
    expect(restarted.accumulatedSeconds).toBe(0);
    expect(computeFocusSnapshot(restarted, t0 + 25 * 60 * 1000 + 15_000).elapsedSeconds).toBe(10);

    const switched = selectFocusPreset(restarted, 90);
    expect(switched.preset).toBe(90);
    expect(switched.accumulatedSeconds).toBe(0);
    expect(switched.startedAtMs).toBeNull();
    expect(resetFocusTimer(restarted).startedAtMs).toBeNull();
  });

  it("round-trips serialized state and recovers safely from corrupt JSON", () => {
    const ctxState = attachFocusContext(startFocusTimer(createIdleFocusTimer(25), 1_700_000_000_000), {
      blockId: "blk-1",
      blockTitle: "Questões · Cardiologia",
      semesterId: "sem-1",
      dateKey: "2026-12-14",
      windowContext: {
        dayOfWeek: 1,
        dateKey: "2026-12-14",
        weekParity: "week_a",
        startTime: "14:00",
        endTime: "16:00",
        shiftLabel: "TARDE",
        initialMode: "focus",
        initialBlockId: "blk-1",
      },
    });
    expect(deserializeFocusTimer(serializeFocusTimer(ctxState))).toEqual(ctxState);
    expect(deserializeFocusTimer("not-json")).toEqual(createIdleFocusTimer());
    expect(deserializeFocusTimer(null)).toEqual(createIdleFocusTimer());
  });
});
