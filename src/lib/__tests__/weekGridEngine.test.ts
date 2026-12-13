import { describe, expect, it } from "vitest";
import type { Exam } from "../../types/domain";
import {
  computeNowLineOffset,
  computeWeekOffsetForDate,
  formatWeekRangeLabel,
  getAnchorMondayKey,
  getDayOfMonth,
  getMondayKey,
  groupExamsByDateKey,
  isSessionPast,
  resolveViewedWeek,
} from "../weekGridEngine";

describe("weekGridEngine — week navigation", () => {
  it("finds the Monday of any date", () => {
    expect(getMondayKey("2026-12-14")).toBe("2026-12-14");
    expect(getMondayKey("2026-12-18")).toBe("2026-12-14");
    expect(getMondayKey("2026-12-20")).toBe("2026-12-14");
    expect(getMondayKey("2027-01-01")).toBe("2026-12-28");
  });

  it("anchors on the current week on weekdays and the next one on weekends", () => {
    expect(getAnchorMondayKey("2026-12-16")).toBe("2026-12-14");
    expect(getAnchorMondayKey("2026-12-19")).toBe("2026-12-21");
    expect(getAnchorMondayKey("2026-12-20")).toBe("2026-12-21");
  });

  it("alternates parity from the current calendar week", () => {
    const wed = "2026-12-16";
    expect(resolveViewedWeek(wed, "week_b", 0)).toEqual({
      mondayKey: "2026-12-14",
      dateKeys: ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"],
      parity: "week_b",
      isAnchorWeek: true,
    });
    expect(resolveViewedWeek(wed, "week_b", 1).parity).toBe("week_a");
    expect(resolveViewedWeek(wed, "week_b", -1).parity).toBe("week_a");
    expect(resolveViewedWeek(wed, "week_b", 2).parity).toBe("week_b");
    expect(resolveViewedWeek(wed, "week_b", -3).mondayKey).toBe("2026-11-23");
  });

  it("opens on next week with inverted parity on weekends", () => {
    const sunday = "2026-12-13"; // belongs to the week of Mon 07/12
    const week = resolveViewedWeek(sunday, "week_a", 0);
    expect(week.mondayKey).toBe("2026-12-14");
    expect(week.parity).toBe("week_b");
    expect(resolveViewedWeek(sunday, "week_a", -1).parity).toBe("week_a");
  });

  it("computes the offset of any date relative to the anchor week", () => {
    expect(computeWeekOffsetForDate("2026-12-16", "2026-12-18")).toBe(0);
    expect(computeWeekOffsetForDate("2026-12-16", "2026-12-21")).toBe(1);
    expect(computeWeekOffsetForDate("2026-12-16", "2026-12-04")).toBe(-2);
    expect(computeWeekOffsetForDate("2026-12-19", "2026-12-21")).toBe(0);
    expect(computeWeekOffsetForDate("2026-12-19", "2026-12-15")).toBe(-1);
  });

  it("formats week range labels across months", () => {
    expect(formatWeekRangeLabel("2026-12-14")).toBe("14 – 18 Dez");
    expect(formatWeekRangeLabel("2026-12-28")).toBe("28 Dez – 1 Jan");
    expect(formatWeekRangeLabel("2027-01-04")).toBe("4 – 8 Jan");
  });
});

function makeExam(id: string, examDate: string, examTime: string): Exam {
  return { id, semesterId: "s1", subjectId: "sub1", title: `Prova ${id}`, examDate, examTime, room: "" };
}

describe("weekGridEngine", () => {
  it("returns the day of month of a date key", () => {
    expect(getDayOfMonth("2026-12-14")).toBe(14);
    expect(getDayOfMonth("2027-01-01")).toBe(1);
  });

  it("groups exams by the requested dates only, sorted by time", () => {
    const week = ["2026-12-14", "2026-12-15", "2026-12-16"];
    const grouped = groupExamsByDateKey(
      [
        makeExam("late", "2026-12-14", "14:00"),
        makeExam("early", "2026-12-14", "08:00"),
        makeExam("untimed", "2026-12-14", ""),
        makeExam("other-week", "2026-12-21", "08:00"),
        makeExam("tue", "2026-12-15", "10:00"),
      ],
      week,
    );

    expect([...grouped.keys()]).toEqual(week);
    expect(grouped.get("2026-12-14")?.map((e) => e.id)).toEqual(["early", "late", "untimed"]);
    expect(grouped.get("2026-12-15")?.map((e) => e.id)).toEqual(["tue"]);
    expect(grouped.get("2026-12-16")).toEqual([]);
    expect(grouped.has("2026-12-21")).toBe(false);
  });

  it("positions the now line inside the grid and hides it outside", () => {
    const pxPerMin = 68 / 60;
    expect(computeNowLineOffset(7 * 60, 7, 20, pxPerMin)).toBe(0);
    expect(computeNowLineOffset(8 * 60 + 30, 7, 20, pxPerMin)).toBeCloseTo(90 * pxPerMin);
    expect(computeNowLineOffset(20 * 60, 7, 20, pxPerMin)).toBeCloseTo(13 * 60 * pxPerMin);
    expect(computeNowLineOffset(6 * 60 + 59, 7, 20, pxPerMin)).toBeNull();
    expect(computeNowLineOffset(20 * 60 + 1, 7, 20, pxPerMin)).toBeNull();
  });

  it("marks sessions as past by date and end time", () => {
    const today = "2026-12-14";
    const now = 10 * 60;
    expect(isSessionPast("2026-12-11", "18:00", today, now)).toBe(true);
    expect(isSessionPast("2026-12-15", "08:00", today, now)).toBe(false);
    expect(isSessionPast(today, "10:00", today, now)).toBe(true);
    expect(isSessionPast(today, "10:01", today, now)).toBe(false);
  });
});
