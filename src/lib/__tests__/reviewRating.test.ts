import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MedFlowDatabase } from "../../db/medflowDb";
import {
  createStudyTopicWithReviews,
  saveExam,
  seedIfEmpty,
  toggleReviewCompleted,
} from "../../db/repository";
import { applyReviewRating, restoreReview } from "../../db/reviewRating";

describe("review rating", () => {
  let testDb: MedFlowDatabase;
  let reviewIds: { d1: string; d7: string; d15: string };

  beforeEach(async () => {
    testDb = new MedFlowDatabase(`medflow_rating_${Math.random().toString(36).slice(2)}`);
    await seedIfEmpty(testDb, new Date("2026-08-10T09:00:00"));
    const [subject] = await testDb.subjects.toArray();
    const topic = await createStudyTopicWithReviews(
      {
        semesterId: subject.semesterId,
        subjectId: subject.id,
        title: "Choque séptico",
        studiedAt: "2026-08-10",
      },
      testDb,
    );
    const reviews = await testDb.reviews.where("topicId").equals(topic.id).toArray();
    const byInterval = (n: number) => reviews.find((r) => r.intervalDays === n)!.id;
    reviewIds = { d1: byInterval(1), d7: byInterval(7), d15: byInterval(15) };
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it("moves the next review sooner when hard, and undo restores it", async () => {
    await toggleReviewCompleted(reviewIds.d1, new Date("2026-08-11T10:00:00"), testDb);
    const before = await testDb.reviews.get(reviewIds.d7);

    const applied = await applyReviewRating(reviewIds.d1, "hard", "2026-08-11", testDb);
    expect(applied?.adjustment).toEqual({ reviewId: reviewIds.d7, dueDate: "2026-08-14", effect: "sooner" });
    expect((await testDb.reviews.get(reviewIds.d7))?.dueDate).toBe("2026-08-14");

    await restoreReview(applied!.previous, testDb);
    expect(await testDb.reviews.get(reviewIds.d7)).toEqual(before);
  });

  it("does nothing for ok or for a review that is not completed", async () => {
    expect(await applyReviewRating(reviewIds.d1, "hard", "2026-08-11", testDb)).toBeNull();
    await toggleReviewCompleted(reviewIds.d1, new Date("2026-08-11T10:00:00"), testDb);
    expect(await applyReviewRating(reviewIds.d1, "ok", "2026-08-11", testDb)).toBeNull();
  });

  it("uses the linked exam date when capping an easy postponement", async () => {
    const [subject] = await testDb.subjects.toArray();
    await saveExam(
      {
        semesterId: subject.semesterId,
        subjectId: subject.id,
        title: "P1",
        examDate: "2026-08-15",
        examTime: "08:00",
        room: "Sala 1",
      },
      testDb,
    );
    const p2 = await saveExam(
      {
        semesterId: subject.semesterId,
        subjectId: subject.id,
        title: "P2",
        examDate: "2026-08-28",
        examTime: "08:00",
        room: "Sala 1",
      },
      testDb,
    );
    const linkedTopic = await createStudyTopicWithReviews(
      {
        semesterId: subject.semesterId,
        subjectId: subject.id,
        examId: p2.id,
        title: "Tema P2",
        studiedAt: "2026-08-10",
      },
      testDb,
    );
    const revs = await testDb.reviews.where("topicId").equals(linkedTopic.id).toArray();
    const d1 = revs.find((r) => r.intervalDays === 1)!;
    await toggleReviewCompleted(d1.id, new Date("2026-08-11T10:00:00"), testDb);

    // Without examId link it would cap at P1 (08-14) or ignore P1; linked to P2 (08-28) it moves freely to 08-20.
    const applied = await applyReviewRating(d1.id, "easy", "2026-08-11", testDb);
    expect(applied?.adjustment.dueDate).toBe("2026-08-20");
  });
});
