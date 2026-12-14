import { queueCloudOperation } from "../lib/cloudSync";
import { planReviewAdjustment, type ReviewAdjustment, type ReviewRating } from "../lib/studyEngine";
import type { SpacedReview } from "../types/domain";
import { db, type MedFlowDatabase } from "./medflowDb";
import { rescheduleReview, shouldSyncCloud } from "./repository";

export interface AppliedReviewRating {
  adjustment: ReviewAdjustment;
  /** The adjusted review before the change, for undo. */
  previous: SpacedReview;
}

/**
 * Applies the self-rating of a completed review to the topic's schedule.
 * Returns null when the rating does not change anything ("ok", or already due sooner).
 */
export async function applyReviewRating(
  completedReviewId: string,
  rating: ReviewRating,
  todayKey: string,
  database: MedFlowDatabase = db,
): Promise<AppliedReviewRating | null> {
  const completed = await database.reviews.get(completedReviewId);
  if (!completed || completed.completedAt === null) return null;

  const topicReviews = await database.reviews.where("topicId").equals(completed.topicId).toArray();
  const topic = await database.studyTopics.get(completed.topicId);
  const linkedExam = topic?.examId ? await database.exams.get(topic.examId) : undefined;
  const nextExam =
    linkedExam && linkedExam.examDate > todayKey
      ? linkedExam
      : topic
        ? (await database.exams.where("subjectId").equals(topic.subjectId).toArray())
            .filter((e) => e.semesterId === topic.semesterId && e.examDate > todayKey)
            .sort((a, b) => a.examDate.localeCompare(b.examDate))[0]
        : undefined;
  const adjustment = planReviewAdjustment(
    completed,
    topicReviews,
    rating,
    todayKey,
    nextExam?.examDate ?? null,
  );
  if (!adjustment) return null;

  const previous = topicReviews.find((r) => r.id === adjustment.reviewId);
  if (!previous) return null;

  await rescheduleReview(adjustment.reviewId, adjustment.dueDate, database);
  return { adjustment, previous };
}

/** Puts a review back exactly as captured (undo of a rating). */
export async function restoreReview(
  review: SpacedReview,
  database: MedFlowDatabase = db,
): Promise<void> {
  await database.reviews.put(review);
  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "upsert_review", review }, database);
  }
}
