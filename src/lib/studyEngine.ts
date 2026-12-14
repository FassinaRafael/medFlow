import { addDays, diffCalendarDays, toDateKey } from "./dateUtils";
import type { Exam, SpacedReview, StudyTopic } from "../types/domain";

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

export interface DueReviewsSplit {
  /** Not completed and due today or earlier, oldest first. */
  pending: SpacedReview[];
  /** Completed today (whatever their original due date), oldest due date first. */
  completedToday: SpacedReview[];
}

export function splitDueReviewsForDate(
  reviews: SpacedReview[],
  todayKey: string,
): DueReviewsSplit {
  const due = getDueReviewsForDate(reviews, todayKey);
  return {
    pending: due.filter((r) => r.completedAt === null),
    completedToday: due.filter((r) => r.completedAt !== null),
  };
}

/**
 * Main list = pending + completed reviews still awaiting a difficulty rating
 * (so the rating prompt is not hidden in the collapsed "Concluídas hoje" group).
 */
export function partitionTodayReviews(
  split: DueReviewsSplit,
  awaitingRatingIds: ReadonlySet<string>,
): { main: SpacedReview[]; completed: SpacedReview[] } {
  const awaiting = split.completedToday.filter((r) => awaitingRatingIds.has(r.id));
  return {
    main: [...split.pending, ...awaiting],
    completed: split.completedToday.filter((r) => !awaitingRatingIds.has(r.id)),
  };
}

export type CompletionTiming =
  | { kind: "late"; daysLate: number }
  | { kind: "onTime" }
  | { kind: "early"; dueDate: string };

/** How a completed review's completion day relates to its planned due date. */
export function classifyCompletionTiming(review: SpacedReview): CompletionTiming | null {
  if (review.completedAt === null) return null;
  const completedKey = isoTimestampToLocalDateKey(review.completedAt);
  const delta = diffCalendarDays(review.dueDate, completedKey);
  if (delta > 0) return { kind: "late", daysLate: delta };
  if (delta < 0) return { kind: "early", dueDate: review.dueDate };
  return { kind: "onTime" };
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
 *   Never pushed past the day before the subject's next exam (`nextExamDate`),
 *   when the review was due before it.
 * - ok: schedule unchanged.
 * Returns null when nothing changes (e.g. the next review is already due sooner).
 */
export function planReviewAdjustment(
  completed: SpacedReview,
  topicReviews: SpacedReview[],
  rating: ReviewRating,
  todayKey: string,
  nextExamDate: string | null = null,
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

  let dueDate = addDays(todayKey, Math.round(plannedGap * 1.5));
  if (nextExamDate && next.dueDate < nextExamDate) {
    const lastDayBeforeExam = addDays(nextExamDate, -1);
    if (dueDate > lastDayBeforeExam) dueDate = lastDayBeforeExam;
  }
  return dueDate > next.dueDate ? { reviewId: next.id, dueDate, effect: "later" } : null;
}

// --- Exam readiness ---

/**
 * overdue: a pending review is past due · ready: every review scheduled up to the exam is done ·
 * inProgress: some of them done · notStarted: none done yet (e.g. a topic just created).
 */
export type ExamTopicStatus = "overdue" | "notStarted" | "inProgress" | "ready";

export interface ExamTopicReadiness {
  topic: StudyTopic;
  status: ExamTopicStatus;
  overdueReviews: number;
  /** All reviews of the topic, regardless of date. */
  totalReviews: number;
  /** Reviews scheduled on or before the exam date (done or not). */
  reviewsBeforeExam: number;
  completedBeforeExam: number;
  /** Earliest pending review date, or null when nothing is pending. */
  nextDueDate: string | null;
}

export interface ExamReadiness {
  topics: ExamTopicReadiness[];
  totalTopics: number;
  readyTopics: number;
  overdueTopics: number;
  reviewsBeforeExam: number;
  completedReviewsBeforeExam: number;
}

const STATUS_ORDER: Record<ExamTopicStatus, number> = {
  overdue: 0,
  notStarted: 1,
  inProgress: 1,
  ready: 2,
};

/**
 * Topics that belong to an exam:
 * - Topics explicitly linked to `exam.id` belong only to that exam.
 * - Unlinked topics belong to every exam of the same subject/semester whose date is >= studiedAt.
 */
export function selectTopicsForExam(
  exam: Pick<Exam, "subjectId" | "semesterId" | "examDate"> & { id?: string },
  topics: ReadonlyArray<StudyTopic>,
): StudyTopic[] {
  return topics.filter((t) => {
    if (t.subjectId !== exam.subjectId || t.semesterId !== exam.semesterId) return false;
    if (t.examId) {
      return exam.id != null && t.examId === exam.id;
    }
    return t.studiedAt <= exam.examDate;
  });
}

/**
 * How prepared the student is for an exam: share of the spaced reviews scheduled
 * up to the exam date that were actually done, for topics of the same subject
 * (and semester) linked to the exam or unlinked and studied up to that date.
 */
export function computeExamReadiness(
  exam: Pick<Exam, "subjectId" | "semesterId" | "examDate"> & { id?: string },
  topics: StudyTopic[],
  reviews: SpacedReview[],
  todayKey: string,
): ExamReadiness {
  const examTopics = selectTopicsForExam(exam, topics);

  const readiness: ExamTopicReadiness[] = examTopics.map((topic) => {
    const topicReviews = reviews.filter((r) => r.topicId === topic.id);
    const beforeExam = topicReviews.filter((r) => r.dueDate <= exam.examDate);
    const completedBeforeExam = beforeExam.filter((r) => r.completedAt !== null).length;
    const pending = topicReviews
      .filter((r) => r.completedAt === null)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const overdueReviews = pending.filter((r) => r.dueDate < todayKey).length;

    let status: ExamTopicStatus;
    if (overdueReviews > 0) status = "overdue";
    else if (beforeExam.length > 0 && completedBeforeExam === beforeExam.length) status = "ready";
    else if (completedBeforeExam > 0) status = "inProgress";
    else status = "notStarted";

    return {
      topic,
      status,
      overdueReviews,
      totalReviews: topicReviews.length,
      reviewsBeforeExam: beforeExam.length,
      completedBeforeExam,
      nextDueDate: pending[0]?.dueDate ?? null,
    };
  });

  readiness.sort(
    (a, b) =>
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      (a.nextDueDate ?? "9999").localeCompare(b.nextDueDate ?? "9999") ||
      a.topic.title.localeCompare(b.topic.title, "pt-BR"),
  );

  return {
    topics: readiness,
    totalTopics: readiness.length,
    readyTopics: readiness.filter((r) => r.status === "ready").length,
    overdueTopics: readiness.filter((r) => r.status === "overdue").length,
    reviewsBeforeExam: readiness.reduce((sum, r) => sum + r.reviewsBeforeExam, 0),
    completedReviewsBeforeExam: readiness.reduce((sum, r) => sum + r.completedBeforeExam, 0),
  };
}
