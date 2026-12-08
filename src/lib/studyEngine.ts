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
