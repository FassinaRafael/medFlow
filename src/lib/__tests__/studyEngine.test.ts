import { describe, expect, it } from "vitest";
import { toDateKey } from "../dateUtils";
import {
  generateSpacedReviews,
  getDaysUntilExam,
  getDueReviewsForDate,
  getExamUrgencyVariant,
  getUpcomingWeekReviews,
  isoTimestampToLocalDateKey,
  planReviewAdjustment,
  computeExamReadiness,
  selectTopicsForExam,
  sortUpcomingExams,
  splitDueReviewsForDate,
  classifyCompletionTiming,
  partitionTodayReviews,
} from "../studyEngine";
import type { SpacedReview } from "../../types/domain";

describe("splitDueReviewsForDate / classifyCompletionTiming", () => {
  const today = "2026-08-12";
  const localNoon = (key: string) => {
    const [y, m, d] = key.split("-").map(Number) as [number, number, number];
    return new Date(y, m - 1, d, 12).toISOString();
  };
  const rev = (id: string, dueDate: string, completedOn: string | null): SpacedReview => ({
    id,
    semesterId: "s1",
    topicId: "t1",
    intervalDays: 7,
    dueDate,
    completedAt: completedOn ? localNoon(completedOn) : null,
  });

  it("separates pending from completed-today and drops older completions", () => {
    const split = splitDueReviewsForDate(
      [
        rev("pending-overdue", "2026-08-10", null),
        rev("pending-today", today, null),
        rev("future", "2026-08-14", null),
        rev("done-early", "2026-08-18", today),
        rev("done-late", "2026-08-09", today),
        rev("done-yesterday", "2026-08-11", "2026-08-11"),
      ],
      today,
    );
    expect(split.pending.map((r) => r.id)).toEqual(["pending-overdue", "pending-today"]);
    expect(split.completedToday.map((r) => r.id)).toEqual(["done-late", "done-early"]);
  });

  it("keeps reviews awaiting a rating in the main list", () => {
    const split = splitDueReviewsForDate(
      [rev("p", today, null), rev("rated", today, today), rev("awaiting", "2026-08-11", today)],
      today,
    );
    const parts = partitionTodayReviews(split, new Set(["awaiting"]));
    expect(parts.main.map((r) => r.id)).toEqual(["p", "awaiting"]);
    expect(parts.completed.map((r) => r.id)).toEqual(["rated"]);
  });

  it("classifies completion as late, on time or early", () => {
    expect(classifyCompletionTiming(rev("a", "2026-08-09", today))).toEqual({
      kind: "late",
      daysLate: 3,
    });
    expect(classifyCompletionTiming(rev("b", today, today))).toEqual({ kind: "onTime" });
    expect(classifyCompletionTiming(rev("c", "2026-08-18", today))).toEqual({
      kind: "early",
      dueDate: "2026-08-18",
    });
    expect(classifyCompletionTiming(rev("d", today, null))).toBeNull();
  });
});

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

describe("planReviewAdjustment", () => {
  const today = "2026-08-11";
  const base = (intervalDays: 1 | 7 | 15, dueDate: string, completedAt: string | null = null) => ({
    id: `rev-t-${intervalDays}`,
    semesterId: "s",
    topicId: "t",
    intervalDays,
    dueDate,
    completedAt,
  });
  // Topic studied 2026-08-10: D+1 = 08-11, D+7 = 08-17, D+15 = 08-25.
  const d1 = base(1, "2026-08-11", "2026-08-11T10:00:00.000Z");
  const d7 = base(7, "2026-08-17");
  const d15 = base(15, "2026-08-25");

  it("keeps the schedule when rated ok", () => {
    expect(planReviewAdjustment(d1, [d1, d7, d15], "ok", today)).toBeNull();
  });

  it("brings the next review sooner when hard (half the 6-day gap)", () => {
    expect(planReviewAdjustment(d1, [d1, d7, d15], "hard", today)).toEqual({
      reviewId: d7.id,
      dueDate: "2026-08-14",
      effect: "sooner",
    });
  });

  it("pushes the next review later when easy (1.5x the 6-day gap)", () => {
    expect(planReviewAdjustment(d1, [d1, d7, d15], "easy", today)).toEqual({
      reviewId: d7.id,
      dueDate: "2026-08-20",
      effect: "later",
    });
  });

  it("does not delay a hard review that is already due sooner", () => {
    const d7Soon = { ...d7, dueDate: "2026-08-12" };
    expect(planReviewAdjustment(d1, [d1, d7Soon, d15], "hard", today)).toBeNull();
  });

  it("reopens the last review in 7 days when it was hard", () => {
    const d15Done = { ...d15, completedAt: "2026-08-25T10:00:00.000Z" };
    const done = [{ ...d1 }, { ...d7, completedAt: "2026-08-17T10:00:00.000Z" }, d15Done];
    expect(planReviewAdjustment(d15Done, done, "hard", "2026-08-25")).toEqual({
      reviewId: d15.id,
      dueDate: "2026-09-01",
      effect: "repeat",
    });
    expect(planReviewAdjustment(d15Done, done, "easy", "2026-08-25")).toBeNull();
  });
});

describe("computeExamReadiness", () => {
  const exam = { subjectId: "cir", semesterId: "s6", examDate: "2026-08-30" };
  const topic = (id: string, studiedAt: string, subjectId = "cir", semesterId = "s6") => ({
    id,
    semesterId,
    subjectId,
    title: `Tema ${id}`,
    studiedAt,
  });
  const review = (topicId: string, dueDate: string, completedAt: string | null = null) => ({
    id: `${topicId}-${dueDate}`,
    semesterId: "s6",
    topicId,
    intervalDays: 1 as const,
    dueDate,
    completedAt,
  });
  const done = "2026-08-01T10:00:00.000Z";
  const today = "2026-08-20";

  it("counts only reviews actually done, so a new topic is not ready", () => {
    const topics = [
      topic("ready", "2026-08-01"),
      topic("late", "2026-08-10"),
      topic("half", "2026-08-05"),
      topic("new", "2026-08-19"),
      topic("other-subject", "2026-08-10", "ped"),
      topic("other-semester", "2026-08-10", "cir", "s5"),
      topic("after-exam", "2026-09-02"),
    ];
    const reviews = [
      review("ready", "2026-08-02", done),
      review("ready", "2026-08-08", done),
      review("ready", "2026-09-05"), // after the exam: ignored for readiness
      review("late", "2026-08-11", done),
      review("late", "2026-08-17"),
      review("half", "2026-08-06", done),
      review("half", "2026-08-25"),
      review("new", "2026-08-20"),
      review("new", "2026-08-26"),
      review("new", "2026-09-03"),
    ];

    const result = computeExamReadiness(exam, topics, reviews, today);

    expect(result.topics.map((t) => [t.topic.id, t.status])).toEqual([
      ["late", "overdue"],
      ["new", "notStarted"],
      ["half", "inProgress"],
      ["ready", "ready"],
    ]);
    expect(result).toMatchObject({
      totalTopics: 4,
      readyTopics: 1,
      overdueTopics: 1,
      reviewsBeforeExam: 8,
      completedReviewsBeforeExam: 4,
    });
    expect(result.topics[1]).toMatchObject({ reviewsBeforeExam: 2, completedBeforeExam: 0 });
  });

  it("returns an empty readiness when no topic was studied", () => {
    expect(computeExamReadiness(exam, [], [], today)).toEqual({
      topics: [],
      totalTopics: 0,
      readyTopics: 0,
      overdueTopics: 0,
      reviewsBeforeExam: 0,
      completedReviewsBeforeExam: 0,
    });
  });

  it("includes topics linked to this exam even if studied later, and excludes topics linked to another exam", () => {
    const p1 = { id: "exam-p1", subjectId: "cir", semesterId: "s6", examDate: "2026-08-25" };
    const p2 = { id: "exam-p2", subjectId: "cir", semesterId: "s6", examDate: "2026-09-20" };
    const topics = [
      { ...topic("t-p1-only", "2026-08-26"), examId: "exam-p1" },
      { ...topic("t-p2-only", "2026-08-10"), examId: "exam-p2" },
      { ...topic("t-general", "2026-08-12"), examId: null },
    ];

    expect(selectTopicsForExam(p1, topics).map((t) => t.id)).toEqual(["t-p1-only", "t-general"]);
    expect(selectTopicsForExam(p2, topics).map((t) => t.id)).toEqual(["t-p2-only", "t-general"]);

    const p1Readiness = computeExamReadiness(p1, topics, [], today);
    expect(p1Readiness.topics.map((t) => t.topic.id)).toEqual(["t-general", "t-p1-only"]);
  });
});

describe("planReviewAdjustment before an exam", () => {
  const review = (intervalDays: 1 | 7 | 15, dueDate: string, completedAt: string | null = null) => ({
    id: `rev-${intervalDays}`,
    semesterId: "s",
    topicId: "t",
    intervalDays,
    dueDate,
    completedAt,
  });
  const d1 = review(1, "2026-08-11", "2026-08-11T10:00:00.000Z");
  const d7 = review(7, "2026-08-17");

  it("caps an easy postponement at the day before the next exam", () => {
    // Without the exam it would move to 08-20.
    expect(planReviewAdjustment(d1, [d1, d7], "easy", "2026-08-11", "2026-08-19")).toEqual({
      reviewId: d7.id,
      dueDate: "2026-08-18",
      effect: "later",
    });
  });

  it("does not postpone at all when the review is already on the eve of the exam", () => {
    expect(planReviewAdjustment(d1, [d1, d7], "easy", "2026-08-11", "2026-08-18")).toBeNull();
  });

  it("ignores exams the review was already scheduled after", () => {
    expect(planReviewAdjustment(d1, [d1, d7], "easy", "2026-08-11", "2026-08-15")).toMatchObject({
      dueDate: "2026-08-20",
    });
  });
});
