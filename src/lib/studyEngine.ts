import { addDays, diffCalendarDays, toDateKey } from "./dateUtils";
import type { Exam, SpacedReview } from "../types/domain";

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isoTimestampToLocalDateKey(value: string): string {
  if (DATE_KEY_RE.test(value)) {
    return value;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value.slice(0, 10);
  }
  return toDateKey(parsed);
}

export const REVIEW_INTERVALS: ReadonlyArray<1 | 7 | 15> = [1, 7, 15];

export function generateSpacedReviews(
  topicId: string,
  semesterId: string,
  studiedAt: string,
): SpacedReview[] {
  return REVIEW_INTERVALS.map((intervalDays) => ({
    id: `rev-${topicId}-${intervalDays}`,
    semesterId,
    topicId,
    intervalDays,
    dueDate: addDays(studiedAt, intervalDays),
    completedAt: null,
  }));
}

export function getDueReviewsForDate(
  reviews: SpacedReview[],
  todayKey: string,
): SpacedReview[] {
  return reviews
    .filter((r) => {
      if (r.completedAt === null) {
        return r.dueDate <= todayKey;
      }
      // Keep reviews completed today visible in the list with strikethrough
      return isoTimestampToLocalDateKey(r.completedAt) === todayKey;
    })
    .slice()
    .sort((a, b) => {
      const aDone = a.completedAt !== null ? 1 : 0;
      const bDone = b.completedAt !== null ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      return a.dueDate.localeCompare(b.dueDate);
    });
}

export function getPendingReviewsCount(
  reviews: SpacedReview[],
  todayKey: string,
): number {
  return reviews.filter((r) => r.completedAt === null && r.dueDate <= todayKey).length;
}

export function getUpcomingWeekReviews(
  reviews: SpacedReview[],
  todayKey: string,
  daysAhead = 7,
): SpacedReview[] {
  const endKey = addDays(todayKey, daysAhead);
  return reviews
    .filter((r) => {
      if (r.dueDate <= todayKey || r.dueDate > endKey) return false;
      if (r.completedAt !== null && isoTimestampToLocalDateKey(r.completedAt) === todayKey) {
        return false;
      }
      return true;
    })
    .slice()
    .sort((a, b) => {
      const dateCmp = a.dueDate.localeCompare(b.dueDate);
      if (dateCmp !== 0) return dateCmp;
      const aDone = a.completedAt !== null ? 1 : 0;
      const bDone = b.completedAt !== null ? 1 : 0;
      return aDone - bDone;
    });
}

export function getDaysUntilExam(examDate: string, todayKey: string): number {
  return diffCalendarDays(todayKey, examDate);
}

export function getExamUrgencyVariant(
  daysRemaining: number,
): "warning" | "theory" | "primary" {
  if (daysRemaining <= 7) return "warning";
  if (daysRemaining <= 14) return "theory";
  return "primary";
}

export function sortUpcomingExams(exams: Exam[], todayKey: string): Exam[] {
  return exams
    .filter((e) => getDaysUntilExam(e.examDate, todayKey) >= 0)
    .slice()
    .sort((a, b) => a.examDate.localeCompare(b.examDate));
}

// --- Adaptive spaced review ---

export type ReviewRating = "hard" | "ok" | "easy";

/** Days until a hard final review comes back. */
export const HARD_FINAL_REVIEW_REPEAT_DAYS = 7;

export interface ReviewAdjustment {
  reviewId: string;
  /** New due date for `reviewId`. */
  dueDate: string;
  /** "sooner"/"later" move the topic's next review; "repeat" reopens the one just completed. */
  effect: "sooner" | "later" | "repeat";
}

/**
 * Adapts the topic's schedule after a review is completed and self-rated.
 * - hard: the next review comes sooner (half the planned gap, counted from today);
 *   if it was the last review, it is reopened in 7 days.
 * - easy: the next review moves later (1.5x the planned gap, counted from today).
 * - ok: schedule unchanged.
 * Returns null when nothing changes (e.g. the next review is already due sooner).
 */
export function planReviewAdjustment(
  completed: SpacedReview,
  topicReviews: SpacedReview[],
  rating: ReviewRating,
  todayKey: string,
): ReviewAdjustment | null {
  if (rating === "ok") return null;

  const next = topicReviews
    .filter((r) => r.id !== completed.id && r.completedAt === null)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];

  if (!next) {
    if (rating !== "hard") return null;
    return {
      reviewId: completed.id,
      dueDate: addDays(todayKey, HARD_FINAL_REVIEW_REPEAT_DAYS),
      effect: "repeat",
    };
  }

  // Gap of the standard ladder (D+1 → D+7 → D+15): 6 or 8 days.
  const plannedGap = Math.max(1, next.intervalDays - completed.intervalDays);

  if (rating === "hard") {
    const dueDate = addDays(todayKey, Math.max(1, Math.ceil(plannedGap / 2)));
    return dueDate < next.dueDate ? { reviewId: next.id, dueDate, effect: "sooner" } : null;
  }

  const dueDate = addDays(todayKey, Math.round(plannedGap * 1.5));
  return dueDate > next.dueDate ? { reviewId: next.id, dueDate, effect: "later" } : null;
}
