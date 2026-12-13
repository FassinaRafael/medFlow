import type {
  Exam,
  FreeWindowBlock,
  FreeWindowContext,
  SpacedReview,
  StudyTopic,
  Subject,
} from "../types/domain";
import { addDays, diffCalendarDays, minutesToTime, timeToMinutes } from "./dateUtils";
import { getBlocksForWindow } from "./freeWindowEngine";

export interface PendingReviewItem {
  review: SpacedReview;
  topicTitle: string;
  subjectName: string;
  subjectId: string | null;
  isOverdue: boolean;
  /** Block that already holds this review in a free window, if any. */
  scheduledBlock: FreeWindowBlock | null;
}

export interface UpcomingExamItem {
  exam: Exam;
  subjectName: string;
  daysUntil: number;
}

export interface GradePendings {
  /** Open reviews (overdue or due in the viewed week) without a block. */
  unscheduled: PendingReviewItem[];
  /** Open reviews (overdue or due in the viewed week) already placed in a window. */
  scheduled: PendingReviewItem[];
  /** Exams from today on, closest first. */
  upcomingExams: UpcomingExamItem[];
}

export interface GradePendingsInput {
  reviews: readonly SpacedReview[];
  topics: readonly StudyTopic[];
  subjects: readonly Subject[];
  exams: readonly Exam[];
  blocks: readonly FreeWindowBlock[];
  /** Monday of the viewed week. */
  weekMondayKey: string;
  todayKey: string;
  maxExams?: number;
}

/**
 * Builds the "Pendências" side panel of the weekly grid: open reviews that matter
 * for the viewed week (plus everything overdue) and the next exams.
 */
export function computeGradePendings(input: GradePendingsInput): GradePendings {
  const { reviews, topics, subjects, exams, blocks, weekMondayKey, todayKey, maxExams = 4 } = input;
  const weekSundayKey = addDays(weekMondayKey, 6);
  const topicMap = new Map(topics.map((t) => [t.id, t]));
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const blockByReview = new Map<string, FreeWindowBlock>();
  for (const block of blocks) {
    if (block.reviewId) blockByReview.set(block.reviewId, block);
  }

  const items: PendingReviewItem[] = [];
  for (const review of reviews) {
    if (review.completedAt !== null) continue;
    const isOverdue = review.dueDate < todayKey;
    const inWeek = review.dueDate >= weekMondayKey && review.dueDate <= weekSundayKey;
    if (!isOverdue && !inWeek) continue;
    const topic = topicMap.get(review.topicId);
    const subject = topic ? subjectMap.get(topic.subjectId) : undefined;
    items.push({
      review,
      topicTitle: topic?.title ?? "Tema",
      subjectName: subject?.name ?? "Disciplina",
      subjectId: topic?.subjectId ?? null,
      isOverdue,
      scheduledBlock: blockByReview.get(review.id) ?? null,
    });
  }
  items.sort(
    (a, b) =>
      a.review.dueDate.localeCompare(b.review.dueDate) ||
      a.topicTitle.localeCompare(b.topicTitle, "pt-BR"),
  );

  const upcomingExams = exams
    .filter((exam) => exam.examDate >= todayKey)
    .slice()
    .sort(
      (a, b) =>
        a.examDate.localeCompare(b.examDate) || (a.examTime || "").localeCompare(b.examTime || ""),
    )
    .slice(0, maxExams)
    .map((exam) => ({
      exam,
      subjectName: subjectMap.get(exam.subjectId)?.name ?? "Disciplina",
      daysUntil: diffCalendarDays(todayKey, exam.examDate),
    }));

  return {
    unscheduled: items.filter((item) => item.scheduledBlock === null),
    scheduled: items.filter((item) => item.scheduledBlock !== null),
    upcomingExams,
  };
}

/** Free gaps (in minutes) left inside a window after removing planned blocks. */
export function computeWindowGaps(
  windowStart: string,
  windowEnd: string,
  plannedBlocks: readonly FreeWindowBlock[],
): Array<{ start: number; end: number }> {
  const winStart = timeToMinutes(windowStart);
  const winEnd = timeToMinutes(windowEnd);
  const occupied = plannedBlocks
    .map((b) => ({
      start: Math.max(winStart, timeToMinutes(b.startTime)),
      end: Math.min(winEnd, timeToMinutes(b.endTime)),
    }))
    .filter((iv) => iv.end > iv.start)
    .sort((a, b) => a.start - b.start);

  const gaps: Array<{ start: number; end: number }> = [];
  let cursor = winStart;
  for (const iv of occupied) {
    if (iv.start > cursor) gaps.push({ start: cursor, end: iv.start });
    cursor = Math.max(cursor, iv.end);
  }
  if (cursor < winEnd) gaps.push({ start: cursor, end: winEnd });
  return gaps;
}

export type PlaceReviewResult =
  | { ok: true; block: Omit<FreeWindowBlock, "id" | "createdAt"> }
  | { ok: false; reason: "already_scheduled" | "window_past" | "no_room" };

export const REVIEW_BLOCK_MINUTES = 45;
export const MIN_REVIEW_BLOCK_MINUTES = 30;

/**
 * Places a review inside one specific free window (drag and drop target).
 * Uses the first gap that fits 45 min, otherwise the first gap of at least 30 min.
 * On today's date the block never starts before `minStartTimeToday`.
 */
export function placeReviewInWindow(params: {
  review: SpacedReview;
  topicTitle: string;
  subjectId: string | null;
  semesterId: string;
  window: Pick<FreeWindowContext, "dayOfWeek" | "dateKey" | "weekParity" | "startTime" | "endTime">;
  existingBlocks: FreeWindowBlock[];
  todayKey: string;
  minStartTimeToday?: string;
}): PlaceReviewResult {
  const { review, topicTitle, subjectId, semesterId, window, existingBlocks, todayKey } = params;
  if (existingBlocks.some((b) => b.reviewId === review.id)) {
    return { ok: false, reason: "already_scheduled" };
  }
  if (window.dateKey < todayKey) return { ok: false, reason: "window_past" };

  const planned = getBlocksForWindow(existingBlocks, {
    semesterId,
    dayOfWeek: window.dayOfWeek,
    weekParity: window.weekParity,
    dateKey: window.dateKey,
    windowStart: window.startTime,
    windowEnd: window.endTime,
  });
  const minStart =
    window.dateKey === todayKey && params.minStartTimeToday
      ? timeToMinutes(params.minStartTimeToday)
      : Number.NEGATIVE_INFINITY;
  const gaps = computeWindowGaps(window.startTime, window.endTime, planned)
    .map((gap) => ({ start: Math.max(gap.start, minStart), end: gap.end }))
    .filter((gap) => gap.end > gap.start);

  if (window.dateKey === todayKey && gaps.length === 0 && minStart >= timeToMinutes(window.endTime)) {
    return { ok: false, reason: "window_past" };
  }

  const gap =
    gaps.find((g) => g.end - g.start >= REVIEW_BLOCK_MINUTES) ??
    gaps.find((g) => g.end - g.start >= MIN_REVIEW_BLOCK_MINUTES);
  if (!gap) return { ok: false, reason: "no_room" };

  const duration = Math.min(REVIEW_BLOCK_MINUTES, gap.end - gap.start);
  return {
    ok: true,
    block: {
      semesterId,
      dayOfWeek: window.dayOfWeek,
      startTime: minutesToTime(gap.start),
      endTime: minutesToTime(gap.start + duration),
      category: "review",
      title: `Revisão D+${review.intervalDays}: ${topicTitle}`,
      recurrence: "once",
      dateKey: window.dateKey,
      subjectId,
      studyFormat: "summary",
      examId: null,
      reviewId: review.id,
      subtypeLabel: `Revisão ${review.intervalDays}d`,
      notes: "",
      completedDates: [],
      loggedMinutes: 0,
      focusLogs: {},
    },
  };
}
