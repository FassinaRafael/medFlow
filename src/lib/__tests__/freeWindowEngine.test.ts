import { describe, expect, it } from "vitest";
import {
  buildMobileShiftTimeline,
  computeDesktopTimeGrid,
  computeEnrichedDayTimeline,
  computeWindowOccupancy,
  formatMinutesBrief,
  getBlocksForWindow,
  hasBlockOverlap,
  isBlockCompletedOnDate,
  resolveWindowContextForBlock,
} from "../freeWindowEngine";
import type { ClassSession, FreeWindowBlock } from "../../types/domain";

function makeBlock(overrides: Partial<FreeWindowBlock>): FreeWindowBlock {
  return {
    id: "blk-1",
    semesterId: "sem-1",
    dayOfWeek: 2,
    startTime: "08:00",
    endTime: "09:30",
    category: "workout",
    title: "Musculação",
    recurrence: "once",
    dateKey: "2026-08-11",
    subjectId: null,
    studyFormat: null,
    examId: null,
    reviewId: null,
    subtypeLabel: "Musculação",
    notes: "",
    completedDates: [],
    loggedMinutes: 0,
    createdAt: "2026-08-10T08:00:00.000Z",
    ...overrides,
  };
}

function makeClass(overrides: Partial<ClassSession>): ClassSession {
  return {
    id: "cls-1",
    semesterId: "sem-1",
    subjectId: "sub-1",
    locationId: null,
    dayOfWeek: 1,
    startTime: "08:00",
    endTime: "10:00",
    classType: "theory",
    groupLabel: "TODOS",
    frequency: "weekly",
    roomOrObs: "Sala 1",
    ...overrides,
  };
}

describe("freeWindowEngine", () => {
  it("filters blocks accurately by recurrence, week parity, and dateKey", () => {
    const blocks: FreeWindowBlock[] = [
      makeBlock({ id: "once-match", recurrence: "once", dateKey: "2026-08-11" }),
      makeBlock({ id: "once-other", recurrence: "once", dateKey: "2026-08-18" }),
      makeBlock({ id: "week-a", recurrence: "week_a", dateKey: null, startTime: "09:30", endTime: "11:00" }),
      makeBlock({ id: "week-b", recurrence: "week_b", dateKey: null, startTime: "09:30", endTime: "11:00" }),
      makeBlock({ id: "weekly", recurrence: "weekly", dateKey: null, startTime: "11:00", endTime: "12:00" }),
    ];

    const resA = getBlocksForWindow(blocks, {
      semesterId: "sem-1",
      dayOfWeek: 2,
      weekParity: "week_a",
      dateKey: "2026-08-11",
      windowStart: "08:00",
      windowEnd: "12:00",
    });

    expect(resA.map((b) => b.id)).toEqual(["once-match", "week-a", "weekly"]);

    const resB = getBlocksForWindow(blocks, {
      semesterId: "sem-1",
      dayOfWeek: 2,
      weekParity: "week_b",
      dateKey: "2026-08-18",
      windowStart: "08:00",
      windowEnd: "12:00",
    });

    expect(resB.map((b) => b.id)).toEqual(["once-other", "week-b", "weekly"]);
  });

  it("computes window occupancy, free time, and suggests next available range", () => {
    const empty = computeWindowOccupancy("08:00", "12:00", []);
    expect(empty.totalMinutes).toBe(240);
    expect(empty.occupiedMinutes).toBe(0);
    expect(empty.freeMinutes).toBe(240);
    expect(empty.percentOccupied).toBe(0);
    expect(empty.nextAvailableRange).toEqual({ startTime: "08:00", endTime: "09:30" });

    const partial = computeWindowOccupancy("08:00", "12:00", [
      makeBlock({ startTime: "08:00", endTime: "09:30" }),
    ]);
    expect(partial.occupiedMinutes).toBe(90);
    expect(partial.freeMinutes).toBe(150);
    expect(partial.percentOccupied).toBe(38);
    expect(partial.nextAvailableRange).toEqual({ startTime: "09:30", endTime: "11:00" });

    const tightRemaining = computeWindowOccupancy("08:00", "12:00", [
      makeBlock({ id: "b1", startTime: "08:00", endTime: "11:00" }),
    ]);
    expect(tightRemaining.freeMinutes).toBe(60);
    expect(tightRemaining.nextAvailableRange).toEqual({ startTime: "11:00", endTime: "12:00" });
  });

  it("detects overlapping sub-blocks while ignoring edited block ID", () => {
    const existing = [makeBlock({ id: "blk-1", startTime: "08:30", endTime: "10:00" })];
    expect(hasBlockOverlap("09:00", "10:30", existing)).toBe(true);
    expect(hasBlockOverlap("10:00", "11:30", existing)).toBe(false);
    expect(hasBlockOverlap("09:00", "10:00", existing, "blk-1")).toBe(false);
  });

  it("tracks date-scoped completion cleanly and formats brief durations", () => {
    const block = makeBlock({ recurrence: "weekly", dateKey: null, completedDates: ["2026-08-11"] });
    expect(isBlockCompletedOnDate(block, "2026-08-11")).toBe(true);
    expect(isBlockCompletedOnDate(block, "2026-08-18")).toBe(false);

    expect(formatMinutesBrief(90)).toBe("1h30");
    expect(formatMinutesBrief(120)).toBe("2h");
    expect(formatMinutesBrief(45)).toBe("45min");
  });

  it("computes desktop time-grid bounds and afternoon free gaps accurately", () => {
    const classes: ClassSession[] = [
      makeClass({ id: "seg-1", dayOfWeek: 1, startTime: "07:00", endTime: "11:00", classType: "practice", frequency: "week_a" }),
      makeClass({ id: "ter-1", dayOfWeek: 2, startTime: "15:30", endTime: "17:30", frequency: "week_a" }),
      makeClass({ id: "ter-2", dayOfWeek: 2, startTime: "17:30", endTime: "18:30" }),
      makeClass({ id: "ter-3", dayOfWeek: 2, startTime: "18:30", endTime: "20:30" }),
      makeClass({ id: "qua-1", dayOfWeek: 3, startTime: "16:30", endTime: "17:30" }),
      makeClass({ id: "qua-2", dayOfWeek: 3, startTime: "17:30", endTime: "19:30" }),
    ];

    const gridA = computeDesktopTimeGrid(classes, "week_a");
    expect(gridA.gridStartHour).toBe(7);
    expect(gridA.gridEndHour).toBe(21);
    expect(gridA.hasAnyNightClass).toBe(true);

    // Tuesday morning 08:00-12:00 is free and afternoon 13:00-15:30 (150m) is free
    expect(gridA.days[2].freeWindows.map((w) => `${w.startTime}-${w.endTime}`)).toEqual([
      "08:00-12:00",
      "13:00-15:30",
    ]);

    // Wednesday afternoon 13:00-16:30 is free; night has conflict from qua-2 ending 19:30
    expect(gridA.days[3].freeWindows.map((w) => `${w.startTime}-${w.endTime}`)).toEqual([
      "08:00-12:00",
      "13:00-16:30",
    ]);

    // Thursday has no classes -> morning, afternoon, and night free windows
    expect(gridA.days[4].freeWindows.map((w) => `${w.startTime}-${w.endTime}`)).toEqual([
      "08:00-12:00",
      "13:00-18:00",
      "18:30-20:30",
    ]);

    // In Week B, Terça 15:30-17:30 is off, so afternoon free window stretches 13:00-17:30
    const gridB = computeDesktopTimeGrid(classes, "week_b");
    expect(gridB.days[2].freeWindows.map((w) => `${w.startTime}-${w.endTime}`)).toEqual([
      "08:00-12:00",
      "13:00-17:30",
    ]);

    // Mobile shift timeline surfaces the same free windows chronologically
    const tueMobileB = buildMobileShiftTimeline(gridB.days[2]);
    expect(tueMobileB.map((s) => s.shift)).toEqual(["MANHÃ", "TARDE", "NOITE"]);
    expect(tueMobileB[0].items.map((i) => i.kind)).toEqual(["free"]);
    expect(tueMobileB[1].items.map((i) => i.kind)).toEqual(["free", "class"]);

    // Enriched daily timeline emits morning + afternoon leading gap + classes on Terça Week B
    const tueTimelineB = computeEnrichedDayTimeline(gridB.days[2].classes, true);
    expect(
      tueTimelineB.map((b) => `${b.kind}:${b.startTime}-${b.endTime}`),
    ).toEqual([
      "free:08:00-12:00",
      "free:13:00-17:30",
      "class:17:30-18:30",
      "class:18:30-20:30",
    ]);

    // Empty weekday emits all free windows cleanly without overlaps
    const emptyTimeline = computeEnrichedDayTimeline([], true);
    expect(
      emptyTimeline.map((b) => `${b.kind}:${b.startTime}-${b.endTime}`),
    ).toEqual([
      "free:08:00-12:00",
      "free:13:00-18:00",
      "free:18:30-20:30",
    ]);
  });

  it("resolves matching free window context for a planned block and falls back safely", () => {
    const classes: ClassSession[] = [
      makeClass({ id: "tue-1", dayOfWeek: 2, startTime: "15:30", endTime: "17:30", frequency: "weekly" }),
    ];

    const afternoonBlock = makeBlock({
      id: "blk-afternoon",
      dayOfWeek: 2,
      startTime: "13:30",
      endTime: "15:00",
    });
    const matchedCtx = resolveWindowContextForBlock({
      block: afternoonBlock,
      classes,
      dateKey: "2026-08-18",
      weekParity: "week_a",
    });
    expect(matchedCtx).toEqual({
      dayOfWeek: 2,
      dateKey: "2026-08-18",
      weekParity: "week_a",
      startTime: "13:00",
      endTime: "15:30",
      shiftLabel: "TARDE",
      initialMode: "plan",
      initialBlockId: "blk-afternoon",
    });

    const outsideBlock = makeBlock({
      id: "blk-outside",
      dayOfWeek: 2,
      startTime: "21:00",
      endTime: "22:00",
    });
    const fallbackCtx = resolveWindowContextForBlock({
      block: outsideBlock,
      classes,
      dateKey: "2026-08-18",
      weekParity: "week_a",
      initialMode: "focus",
    });
    expect(fallbackCtx).toEqual({
      dayOfWeek: 2,
      dateKey: "2026-08-18",
      weekParity: "week_a",
      startTime: "21:00",
      endTime: "22:00",
      shiftLabel: "NOITE",
      initialMode: "focus",
      initialBlockId: "blk-outside",
    });
  });
});
