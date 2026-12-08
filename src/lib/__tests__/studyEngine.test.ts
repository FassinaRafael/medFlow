import { describe, expect, it } from "vitest";
import { toDateKey } from "../dateUtils";
import {
  generateSpacedReviews,
  getDaysUntilExam,
  getDueReviewsForDate,
  getExamUrgencyVariant,
  getUpcomingWeekReviews,
  isoTimestampToLocalDateKey,
  sortUpcomingExams,
} from "../studyEngine";

describe("studyEngine", () => {
  it("generates D+1, D+7, and D+15 spaced reviews", () => {
    const reviews = generateSpacedReviews("top-1", "sem-1", "2026-08-10");
    expect(reviews).toHaveLength(3);
    expect(reviews.map((r) => [r.intervalDays, r.dueDate])).toEqual([
      [1, "2026-08-11"],
      [7, "2026-08-17"],
      [15, "2026-08-25"],
    ]);
  });

  it("returns pending overdue/today reviews plus completed today reviews", () => {
    const reviews = [
      {
        id: "r1",
        semesterId: "s1",
        topicId: "t1",
        intervalDays: 1 as const,
        dueDate: "2026-08-09",
        completedAt: null,
      },
      {
        id: "r2",
        semesterId: "s1",
        topicId: "t2",
        intervalDays: 7 as const,
        dueDate: "2026-08-10",
        completedAt: "2026-08-10T14:00:00.000Z",
      },
      {
        id: "r3",
        semesterId: "s1",
        topicId: "t3",
        intervalDays: 15 as const,
        dueDate: "2026-08-20",
        completedAt: null,
      },
    ];

    const due = getDueReviewsForDate(reviews, "2026-08-10");
    expect(due.map((r) => r.id)).toEqual(["r1", "r2"]);
  });

  it("calculates days until exam and urgency variants", () => {
    expect(getDaysUntilExam("2026-08-16", "2026-08-10")).toBe(6);
    expect(getExamUrgencyVariant(6)).toBe("warning");
    expect(getExamUrgencyVariant(14)).toBe("theory");
    expect(getExamUrgencyVariant(21)).toBe("primary");
  });

  it("filters out past exams and sorts upcoming chronologically", () => {
    const exams = [
      {
        id: "e1",
        semesterId: "s1",
        subjectId: "sub1",
        title: "Past",
        examDate: "2026-08-05",
        examTime: "08:00",
        room: "101",
      },
      {
        id: "e2",
        semesterId: "s1",
        subjectId: "sub1",
        title: "Later",
        examDate: "2026-08-25",
        examTime: "08:00",
        room: "102",
      },
      {
        id: "e3",
        semesterId: "s1",
        subjectId: "sub1",
        title: "Soon",
        examDate: "2026-08-12",
        examTime: "08:00",
        room: "103",
      },
    ];

    const sorted = sortUpcomingExams(exams, "2026-08-10");
    expect(sorted.map((e) => e.id)).toEqual(["e3", "e2"]);
  });

  it("matches late-night completedAt timestamps using local calendar day rather than UTC slice", () => {
    const localLateNight = new Date(2026, 7, 10, 21, 30, 0);
    const localTodayKey = toDateKey(localLateNight);
    const completedIso = localLateNight.toISOString();

    expect(isoTimestampToLocalDateKey("2026-08-10")).toBe("2026-08-10");
    expect(isoTimestampToLocalDateKey(completedIso)).toBe(localTodayKey);

    const due = getDueReviewsForDate(
      [
        {
          id: "r-late",
          semesterId: "s1",
          topicId: "t1",
          intervalDays: 1,
          dueDate: localTodayKey,
          completedAt: completedIso,
        },
      ],
      localTodayKey,
    );
    expect(due.map((r) => r.id)).toEqual(["r-late"]);
  });

  it("returns upcoming week reviews (D+1..D+7) sorted chronologically while excluding today/completed-today and D+15", () => {
    const reviews = [
      {
        id: "r-overdue",
        semesterId: "s1",
        topicId: "t1",
        intervalDays: 1 as const,
        dueDate: "2026-08-09",
        completedAt: null,
      },
      {
        id: "r-today",
        semesterId: "s1",
        topicId: "t1",
        intervalDays: 1 as const,
        dueDate: "2026-08-10",
        completedAt: null,
      },
      {
        id: "r-done-today-rescheduled",
        semesterId: "s1",
        topicId: "t1",
        intervalDays: 1 as const,
        dueDate: "2026-08-12",
        completedAt: "2026-08-10T14:00:00.000Z",
      },
      {
        id: "r-d7",
        semesterId: "s1",
        topicId: "t1",
        intervalDays: 7 as const,
        dueDate: "2026-08-17",
        completedAt: null,
      },
      {
        id: "r-d1",
        semesterId: "s1",
        topicId: "t1",
        intervalDays: 1 as const,
        dueDate: "2026-08-11",
        completedAt: null,
      },
      {
        id: "r-d15",
        semesterId: "s1",
        topicId: "t1",
        intervalDays: 15 as const,
        dueDate: "2026-08-25",
        completedAt: null,
      },
    ];

    const upcoming = getUpcomingWeekReviews(reviews, "2026-08-10", 7);
    expect(upcoming.map((r) => r.id)).toEqual(["r-d1", "r-d7"]);
  });
});
