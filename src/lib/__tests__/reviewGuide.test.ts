import { describe, expect, it } from "vitest";
import {
  getNextPendingReviewForTopic,
  getNextReviewDateAfter,
  getReviewStage,
} from "../reviewGuide";
import type { SpacedReview } from "../../types/domain";

const review = (overrides: Partial<SpacedReview>): SpacedReview => ({
  id: "r",
  semesterId: "s",
  topicId: "t1",
  intervalDays: 1,
  dueDate: "2026-12-14",
  completedAt: null,
  ...overrides,
});

describe("getReviewStage", () => {
  it("maps the D+1/D+7/D+15 ladder to steps 1, 2 and 3 of 3", () => {
    expect(getReviewStage(1)).toMatchObject({ step: 1, total: 3, label: "1ª revisão" });
    expect(getReviewStage(7)).toMatchObject({ step: 2, total: 3, label: "2ª revisão" });
    expect(getReviewStage(15)).toMatchObject({ step: 3, total: 3, label: "3ª revisão" });
  });

  it("gives a different, non-empty tip for each step", () => {
    const tips = [1, 7, 15].map((d) => getReviewStage(d as 1 | 7 | 15).tip);
    expect(new Set(tips).size).toBe(3);
    tips.forEach((tip) => expect(tip.length).toBeGreaterThan(0));
  });
});

describe("getNextPendingReviewForTopic", () => {
  it("returns the earliest pending review of the same topic, ignoring the given one", () => {
    const reviews = [
      review({
        id: "a",
        intervalDays: 1,
        dueDate: "2026-12-12",
        completedAt: "2026-12-13T10:00:00Z",
      }),
      review({ id: "c", intervalDays: 15, dueDate: "2026-12-26" }),
      review({ id: "b", intervalDays: 7, dueDate: "2026-12-18" }),
      review({ id: "x", topicId: "t2", dueDate: "2026-12-14" }),
    ];
    expect(getNextPendingReviewForTopic(reviews, "t1", "a")?.id).toBe("b");
  });

  it("returns null when the topic has no pending review left", () => {
    const reviews = [review({ id: "a", completedAt: "2026-12-13T10:00:00Z" })];
    expect(getNextPendingReviewForTopic(reviews, "t1", "a")).toBeNull();
  });
});

describe("getNextReviewDateAfter", () => {
  it("returns the earliest pending due date strictly after today", () => {
    const reviews = [
      review({ id: "a", dueDate: "2026-12-13" }),
      review({ id: "b", dueDate: "2026-12-20" }),
      review({ id: "c", dueDate: "2026-12-16" }),
      review({ id: "d", dueDate: "2026-12-15", completedAt: "2026-12-13T10:00:00Z" }),
    ];
    expect(getNextReviewDateAfter(reviews, "2026-12-13")).toBe("2026-12-16");
  });

  it("returns null when nothing is pending ahead", () => {
    expect(getNextReviewDateAfter([review({ dueDate: "2026-12-10" })], "2026-12-13")).toBeNull();
  });
});
