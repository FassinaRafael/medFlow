import { describe, expect, it } from "vitest";
import {
  getTopicMastery,
  summarizeOverallMastery,
  summarizeSubjectMastery,
} from "../topicMastery";
import type { SpacedReview, StudyTopic } from "../../types/domain";

const topic = (id: string, subjectId = "sub"): StudyTopic => ({
  id,
  semesterId: "s1",
  subjectId,
  title: `Tema ${id}`,
  studiedAt: "2026-08-01",
});

const rev = (
  topicId: string,
  intervalDays: 1 | 7 | 15,
  completedAt: string | null,
): SpacedReview => ({
  id: `${topicId}-${intervalDays}`,
  semesterId: "s1",
  topicId,
  intervalDays,
  dueDate: "2026-08-10",
  completedAt,
});

const done = (day: number) => new Date(2026, 7, day, 12).toISOString();

describe("getTopicMastery", () => {
  it("is mastered once every review, the last one included, is done", () => {
    const reviews = [
      rev("t", 1, done(2)),
      rev("t", 7, done(8)),
      rev("t", 15, done(16)),
    ];
    expect(getTopicMastery(reviews)).toEqual({
      mastered: true,
      masteredOn: "2026-08-16",
    });
  });

  it("is not mastered while a review is pending (e.g. reopened after a hard rating)", () => {
    const reviews = [
      rev("t", 1, done(2)),
      rev("t", 7, done(8)),
      rev("t", 15, null),
    ];
    expect(getTopicMastery(reviews)).toEqual({
      mastered: false,
      masteredOn: null,
    });
  });

  it("is not mastered without any review", () => {
    expect(getTopicMastery([])).toEqual({ mastered: false, masteredOn: null });
  });
});

describe("summarizeSubjectMastery", () => {
  it("counts mastered topics of the subject only", () => {
    const topics = [
      topic("a"),
      topic("b"),
      topic("c"),
      topic("other", "sub-2"),
    ];
    const reviews = [
      rev("a", 1, done(2)),
      rev("a", 7, done(8)),
      rev("a", 15, done(16)),
      rev("b", 1, done(2)),
      rev("b", 7, null),
      rev("other", 1, done(2)),
    ];
    expect(summarizeSubjectMastery("sub", topics, reviews)).toEqual({
      totalTopics: 3,
      masteredTopics: 1,
      percent: 33,
      masteredTopicIds: new Set(["a"]),
    });
  });

  it("returns zeros for a subject without topics", () => {
    expect(summarizeSubjectMastery("sub", [], [])).toEqual({
      totalTopics: 0,
      masteredTopics: 0,
      percent: 0,
      masteredTopicIds: new Set(),
    });
  });
});

describe("summarizeOverallMastery", () => {
  it("counts mastered topics and those mastered since a date", () => {
    const topics = [topic("a"), topic("b", "sub-2"), topic("c")];
    const reviews = [
      rev("a", 1, done(2)),
      rev("a", 15, done(10)),
      rev("b", 1, done(2)),
      rev("b", 15, done(18)),
      rev("c", 1, null),
    ];
    expect(summarizeOverallMastery(topics, reviews, "2026-08-17")).toEqual({
      totalTopics: 3,
      masteredTopics: 2,
      masteredSince: 1,
    });
  });
});
