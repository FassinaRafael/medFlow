import { describe, expect, it } from "vitest";
import {
  OVERDUE_REDISTRIBUTION_DAILY_LIMIT,
  countOverdueReviews,
  planOverdueRedistribution,
} from "../overdueReviewsEngine";
import type { SpacedReview } from "../../types/domain";

const today = "2026-08-12";

const rev = (
  id: string,
  dueDate: string,
  opts: {
    topicId?: string;
    intervalDays?: 1 | 7 | 15;
    completedAt?: string | null;
  } = {},
): SpacedReview => ({
  id,
  semesterId: "s1",
  topicId: opts.topicId ?? `topic-${id}`,
  intervalDays: opts.intervalDays ?? 1,
  dueDate,
  completedAt: opts.completedAt ?? null,
});

const datesById = (moves: ReturnType<typeof planOverdueRedistribution>) =>
  Object.fromEntries(moves.map((m) => [m.reviewId, m.toDate]));

describe("countOverdueReviews", () => {
  it("counts only pending reviews due before today", () => {
    const reviews = [
      rev("a", "2026-08-10"),
      rev("b", "2026-08-12"),
      rev("c", "2026-08-01", { completedAt: "2026-08-02T12:00:00.000Z" }),
      rev("d", "2026-08-11"),
    ];
    expect(countOverdueReviews(reviews, today)).toBe(2);
  });
});

describe("planOverdueRedistribution", () => {
  it("returns no moves when nothing is overdue", () => {
    expect(planOverdueRedistribution([rev("a", today), rev("b", "2026-08-20")], today)).toEqual([]);
  });

  it("fills today first, then the following days, respecting the daily limit", () => {
    const reviews = ["a", "b", "c", "d", "e"].map((id, i) => rev(id, `2026-08-0${i + 1}`));
    const moves = planOverdueRedistribution(reviews, today, { dailyLimit: 2 });
    expect(datesById(moves)).toEqual({
      a: "2026-08-12",
      b: "2026-08-12",
      c: "2026-08-13",
      d: "2026-08-13",
      e: "2026-08-14",
    });
    expect(moves.find((m) => m.reviewId === "a")?.fromDate).toBe("2026-08-01");
  });

  it("counts reviews already scheduled on a day toward its limit", () => {
    const reviews = [
      rev("today-1", today),
      rev("today-2", today),
      rev("tomorrow-1", "2026-08-13"),
      rev("late-1", "2026-08-05"),
      rev("late-2", "2026-08-06"),
    ];
    const moves = planOverdueRedistribution(reviews, today, { dailyLimit: 3 });
    expect(datesById(moves)).toEqual({
      "late-1": "2026-08-12",
      "late-2": "2026-08-13",
    });
  });

  it("ignores completed reviews when computing the daily load", () => {
    const reviews = [
      rev("done", today, { completedAt: "2026-08-12T10:00:00.000Z" }),
      rev("late", "2026-08-01"),
    ];
    const moves = planOverdueRedistribution(reviews, today, { dailyLimit: 1 });
    expect(datesById(moves)).toEqual({ late: today });
  });

  it("puts the oldest overdue review first, then earlier stages", () => {
    const reviews = [
      rev("newer", "2026-08-10"),
      rev("older-15", "2026-08-03", { intervalDays: 15 }),
      rev("older-1", "2026-08-03", { intervalDays: 1 }),
    ];
    const moves = planOverdueRedistribution(reviews, today, { dailyLimit: 1 });
    expect(moves.map((m) => m.reviewId)).toEqual(["older-1", "older-15", "newer"]);
    expect(datesById(moves)).toEqual({
      "older-1": "2026-08-12",
      "older-15": "2026-08-13",
      newer: "2026-08-14",
    });
  });

  it("prioritizes topics with the nearest upcoming exam", () => {
    const reviews = [
      rev("no-exam", "2026-08-01", { topicId: "t-none" }),
      rev("far-exam", "2026-08-05", { topicId: "t-far" }),
      rev("near-exam", "2026-08-09", { topicId: "t-near" }),
    ];
    const moves = planOverdueRedistribution(reviews, today, {
      dailyLimit: 1,
      nextExamDateByTopicId: new Map([
        ["t-far", "2026-09-30"],
        ["t-near", "2026-08-15"],
      ]),
    });
    expect(moves.map((m) => m.reviewId)).toEqual(["near-exam", "far-exam", "no-exam"]);
  });

  it("never schedules two stages of the same topic on the same day", () => {
    const reviews = [
      rev("t-d1", "2026-08-01", { topicId: "t", intervalDays: 1 }),
      rev("t-d7", "2026-08-07", { topicId: "t", intervalDays: 7 }),
      rev("other", "2026-08-08"),
    ];
    const moves = planOverdueRedistribution(reviews, today, { dailyLimit: 5 });
    expect(datesById(moves)).toEqual({
      "t-d1": "2026-08-12",
      "t-d7": "2026-08-13",
      other: "2026-08-12",
    });
  });

  it("keeps stages of a topic in order even when a later stage fell due first", () => {
    const reviews = [
      rev("t-d15", "2026-08-02", { topicId: "t", intervalDays: 15 }),
      rev("t-d7", "2026-08-05", { topicId: "t", intervalDays: 7 }),
    ];
    const moves = planOverdueRedistribution(reviews, today, { dailyLimit: 5 });
    expect(datesById(moves)).toEqual({
      "t-d7": "2026-08-12",
      "t-d15": "2026-08-13",
    });
  });

  it("pushes a later, not-overdue stage of the same topic past the moved overdue one", () => {
    const reviews = [
      // today and tomorrow are already full with other topics
      rev("x1", today),
      rev("x2", today),
      rev("x3", today),
      rev("y1", "2026-08-13"),
      rev("y2", "2026-08-13"),
      rev("y3", "2026-08-13"),
      rev("t-d1", "2026-08-01", { topicId: "t", intervalDays: 1 }),
      rev("t-d7", "2026-08-13", { topicId: "t", intervalDays: 7 }),
      rev("t-d15", "2026-08-20", { topicId: "t", intervalDays: 15 }),
    ];
    const moves = planOverdueRedistribution(reviews, today);
    const dates = datesById(moves);
    expect(dates["t-d1"]).toBe("2026-08-14");
    expect(dates["t-d7"]).toBe("2026-08-15");
    // D+15 was already after the new D+7 date: left alone
    expect(dates["t-d15"]).toBeUndefined();
    expect(moves.find((m) => m.reviewId === "t-d7")?.fromDate).toBe("2026-08-13");
  });

  it("does not leave two stages of a topic on the same day when a later one is due today", () => {
    const reviews = [
      rev("t-d1", "2026-08-01", { topicId: "t", intervalDays: 1 }),
      rev("t-d7", today, { topicId: "t", intervalDays: 7 }),
    ];
    const dates = datesById(planOverdueRedistribution(reviews, today));
    expect(dates["t-d1"]).toBe(today);
    expect(dates["t-d7"]).toBe("2026-08-13");
  });

  it("leaves topics without overdue reviews untouched", () => {
    const reviews = [rev("a", "2026-08-01"), rev("b-d7", today, { topicId: "b", intervalDays: 7 })];
    expect(planOverdueRedistribution(reviews, today).map((m) => m.reviewId)).toEqual(["a"]);
  });

  it("uses a gentle default daily limit", () => {
    expect(OVERDUE_REDISTRIBUTION_DAILY_LIMIT).toBe(3);
    const reviews = ["a", "b", "c", "d"].map((id) => rev(id, "2026-08-01"));
    const moves = planOverdueRedistribution(reviews, today);
    expect(moves.filter((m) => m.toDate === today)).toHaveLength(3);
  });
});
