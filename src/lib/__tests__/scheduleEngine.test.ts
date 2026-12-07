import { describe, expect, it } from "vitest";
import { buildInitialSeed } from "../../data/seedData";
import { formatCompactDuration } from "../dateUtils";
import {
  computeDayTimeline,
  computeShiftBlocks,
  computeWeekParity,
  computeWeeklySummary,
  findNextPractice,
  getClassesForDay,
  getNightConflictClass,
} from "../scheduleEngine";

describe("scheduleEngine", () => {
  const seed = buildInitialSeed(new Date("2026-08-10T08:00:00"));
  const p6Classes = seed.classes;

  it("computes Week A and Week B parity correctly from weekAStartDate", () => {
    expect(computeWeekParity("2026-08-03", "2026-08-03")).toBe("week_a");
    expect(computeWeekParity("2026-08-07", "2026-08-03")).toBe("week_a");
    expect(computeWeekParity("2026-08-10", "2026-08-03")).toBe("week_b");
    expect(computeWeekParity("2026-08-17", "2026-08-03")).toBe("week_a");
  });

  it("filters biweekly classes correctly between Week A and Week B", () => {
    const monWeekA = getClassesForDay(p6Classes, 1, "week_a");
    const monWeekB = getClassesForDay(p6Classes, 1, "week_b");

    expect(monWeekA).toHaveLength(3);
    expect(monWeekA[0].startTime).toBe("07:00");
    expect(monWeekB).toHaveLength(2);
    expect(monWeekB[0].startTime).toBe("13:30");
  });

  it("detects lunch free window in Monday Week A timeline", () => {
    const monWeekA = getClassesForDay(p6Classes, 1, "week_a");
    const timeline = computeDayTimeline(monWeekA);

    const freeBlocks = timeline.filter((b) => b.kind === "free");
    expect(freeBlocks).toHaveLength(1);
    expect(freeBlocks[0].startTime).toBe("11:00");
    expect(freeBlocks[0].endTime).toBe("13:30");
    expect(freeBlocks[0].label).toContain("Almoço e Revisão Rápida");
    expect(freeBlocks[0].label).toContain("2h30 livres");
  });

  it("marks afternoon as free shift on Thursday Week A", () => {
    const thuWeekA = getClassesForDay(p6Classes, 4, "week_a");
    const shifts = computeShiftBlocks(thuWeekA);

    expect(shifts[0].shift).toBe("MANHÃ");
    expect(shifts[0].classes).toHaveLength(1);
    expect(shifts[1].shift).toBe("TARDE");
    expect(shifts[1].freeWindow).not.toBeNull();
    expect(shifts[1].freeWindow?.durationLabel).toBe("5h livres");
  });

  it("finds next practice across week rollover when none left in current week", () => {
    // Friday afternoon of Week B -> next practice is Monday 07:00 of Week A
    const result = findNextPractice(p6Classes, 5, 14 * 60, "week_b");
    expect(result).not.toBeNull();
    expect(result?.dayOfWeek).toBe(1);
    expect(result?.weekParity).toBe("week_a");
    expect(result?.classSession.id).toBe("cls-seg-cirurgia-pratica");
    expect(result?.isToday).toBe(false);
  });

  it("computes accurate weekly summary counts for Week A and Week B", () => {
    const summaryA = computeWeeklySummary(p6Classes, "week_a");
    expect(summaryA.practicesCount).toBe(4);
    expect(summaryA.theoriesCount).toBe(9);
    expect(summaryA.freeShiftsCount).toBe(2);

    const summaryB = computeWeeklySummary(p6Classes, "week_b");
    expect(summaryB.practicesCount).toBe(1);
    expect(summaryB.theoriesCount).toBe(8);
  });

  it("formats compact durations cleanly for iPad timeline", () => {
    expect(formatCompactDuration(240)).toBe("4h00");
    expect(formatCompactDuration(150)).toBe("2h30");
    expect(formatCompactDuration(60)).toBe("1h00");
    expect(formatCompactDuration(45)).toBe("0h45");
  });

  it("detects afternoon class extending past 18:00 so night free window is suppressed", () => {
    const wedWeekA = getClassesForDay(p6Classes, 3, "week_a");
    const conflict = getNightConflictClass(wedWeekA);
    expect(conflict).toBeDefined();
    expect(conflict?.startTime).toBe("17:30");
    expect(conflict?.endTime).toBe("19:30");
  });
});
