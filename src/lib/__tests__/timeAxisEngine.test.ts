import { describe, expect, it } from "vitest";
import { buildTimeAxis, computeWeekLoad } from "../timeAxisEngine";

describe("buildTimeAxis", () => {
  const occupied = [
    { startTime: "08:00", endTime: "12:00" },
    { startTime: "13:30", endTime: "15:30" },
  ];

  it("keeps a linear scale when not compacting", () => {
    const axis = buildTimeAxis({
      startHour: 7,
      endHour: 16,
      pxPerHour: 60,
      collapsedHeight: 20,
      occupied,
      compact: false,
    });
    expect(axis.totalHeight).toBe(9 * 60);
    expect(axis.rows.every((r) => !r.collapsed)).toBe(true);
    expect(axis.toPx(8 * 60 + 30)).toBe(90);
  });

  it("collapses hours nothing touches and maps times through the shorter scale", () => {
    const axis = buildTimeAxis({
      startHour: 7,
      endHour: 16,
      pxPerHour: 60,
      collapsedHeight: 20,
      occupied,
      compact: true,
    });
    expect(axis.rows.filter((r) => r.collapsed).map((r) => r.hour)).toEqual([7, 12]);
    // 07 (20) + 08..11 (4 × 60) + 12 (20) + 13..15 (3 × 60)
    expect(axis.totalHeight).toBe(20 + 240 + 20 + 180);
    expect(axis.toPx(7 * 60)).toBe(0);
    expect(axis.toPx(8 * 60)).toBe(20);
    expect(axis.toPx(12 * 60 + 30)).toBe(20 + 240 + 10);
    expect(axis.toPx(13 * 60 + 30)).toBe(20 + 240 + 20 + 30);
    expect(axis.toPx(16 * 60)).toBe(axis.totalHeight);
    expect(axis.toPx(23 * 60)).toBe(axis.totalHeight);
  });

  it("keeps an hour open when a range only touches part of it", () => {
    const axis = buildTimeAxis({
      startHour: 12,
      endHour: 14,
      pxPerHour: 60,
      collapsedHeight: 20,
      occupied: [{ startTime: "12:50", endTime: "13:00" }],
      compact: true,
    });
    expect(axis.rows.map((r) => r.collapsed)).toEqual([false, true]);
  });
});

describe("computeWeekLoad", () => {
  it("sums class time, free time and planned time capped by each window", () => {
    expect(
      computeWeekLoad({
        classes: [
          { startTime: "08:00", endTime: "11:00" },
          { startTime: "14:00", endTime: "16:00" },
        ],
        windows: [
          { startTime: "08:00", endTime: "12:00", plannedMinutes: 90 },
          { startTime: "13:00", endTime: "14:00", plannedMinutes: 120 },
        ],
        examsCount: 2,
      }),
    ).toEqual({
      classMinutes: 300,
      freeMinutes: 300,
      plannedMinutes: 150,
      plannedPercent: 50,
      examsCount: 2,
    });
  });

  it("handles a week without free time", () => {
    expect(computeWeekLoad({ classes: [], windows: [], examsCount: 0 }).plannedPercent).toBe(0);
  });
});
