import { describe, expect, it } from "vitest";
import { computeReviewStreak } from "../reviewStreakEngine";
import type { SpacedReview } from "../../types/domain";

const today = "2026-08-20";

/** Local-noon ISO timestamp, so the local date key is stable in any time zone. */
const at = (dateKey: string) => {
  const [y, m, d] = dateKey.split("-").map(Number) as [number, number, number];
  return new Date(y, m - 1, d, 12).toISOString();
};

let seq = 0;
const doneOn = (dateKey: string): SpacedReview => ({
  id: `r${seq++}`,
  semesterId: "s1",
  topicId: "t",
  intervalDays: 1,
  dueDate: dateKey,
  completedAt: at(dateKey),
});
const pending = (dueDate: string): SpacedReview => ({
  ...doneOn(dueDate),
  completedAt: null,
});

describe("computeReviewStreak", () => {
  it("is zero without completed reviews", () => {
    const streak = computeReviewStreak([pending(today)], today);
    expect(streak).toMatchObject({ current: 0, best: 0, reviewedToday: false });
  });

  it("counts consecutive days ending today", () => {
    const reviews = [
      "2026-08-18",
      "2026-08-19",
      "2026-08-20",
      "2026-08-20",
    ].map(doneOn);
    expect(computeReviewStreak(reviews, today)).toMatchObject({
      current: 3,
      best: 3,
      reviewedToday: true,
    });
  });

  it("keeps yesterday's streak alive while today is not over", () => {
    const reviews = ["2026-08-17", "2026-08-18", "2026-08-19"].map(doneOn);
    expect(computeReviewStreak(reviews, today)).toMatchObject({
      current: 3,
      reviewedToday: false,
    });
  });

  it("resets after a day without reviews, but remembers the best run", () => {
    const reviews = [
      "2026-08-10",
      "2026-08-11",
      "2026-08-12",
      "2026-08-13",
      "2026-08-18",
    ].map(doneOn);
    expect(computeReviewStreak(reviews, today)).toMatchObject({
      current: 0,
      best: 4,
    });
  });

  it("ignores completions dated in the future", () => {
    const reviews = [doneOn("2026-08-20"), doneOn("2026-08-21")];
    expect(computeReviewStreak(reviews, today)).toMatchObject({
      current: 1,
      best: 1,
    });
  });

  it("lists the last days with how many reviews were done on each", () => {
    const reviews = ["2026-08-19", "2026-08-20", "2026-08-20"].map(doneOn);
    const { lastDays } = computeReviewStreak(reviews, today, 3);
    expect(lastDays).toEqual([
      { dateKey: "2026-08-18", reviewedCount: 0, isToday: false },
      { dateKey: "2026-08-19", reviewedCount: 1, isToday: false },
      { dateKey: "2026-08-20", reviewedCount: 2, isToday: true },
    ]);
  });
});
