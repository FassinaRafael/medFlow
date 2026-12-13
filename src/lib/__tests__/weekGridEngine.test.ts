import { describe, expect, it } from "vitest";
import type { Exam } from "../../types/domain";
import {
  computeNowLineOffset,
  getDayOfMonth,
  groupExamsByDateKey,
  isSessionPast,
} from "../weekGridEngine";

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
