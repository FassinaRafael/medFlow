import { addDays } from "./dateUtils";
import type { SpacedReview } from "../types/domain";

/**
 * Pure rules for "Reorganizar atrasadas": spread overdue reviews over today and the
 * following days instead of piling them all on today. Kept out of studyEngine so the
 * daily-digest bundle does not depend on it.
 */

/** Max pending reviews per day after redistribution (existing ones included). */
export const OVERDUE_REDISTRIBUTION_DAILY_LIMIT = 3;

export interface ReviewMove {
  reviewId: string;
  fromDate: string;
  toDate: string;
}

export interface OverdueRedistributionOptions {
  dailyLimit?: number;
  /** Date of the nearest upcoming exam of each topic's subject; those topics go first. */
  nextExamDateByTopicId?: ReadonlyMap<string, string>;
}

const isOverdue = (review: SpacedReview, todayKey: string): boolean =>
  review.completedAt === null && review.dueDate < todayKey;

export function countOverdueReviews(
  reviews: ReadonlyArray<SpacedReview>,
  todayKey: string,
): number {
  return reviews.filter((r) => isOverdue(r, todayKey)).length;
}

/**
 * Plans new due dates for every overdue review, starting today. Each day holds at most
 * `dailyLimit` pending reviews, counting the ones already due that day. Order: nearest
 * exam first, then oldest due date, then earlier stage. Two stages of the same topic
 * never land on the same day, and stages keep their order (D+1 → D+7 → D+15): a later,
 * not-overdue stage that would fall on or before a moved one is pushed after it too
 * (its move has `fromDate >= todayKey`).
 */
export function planOverdueRedistribution(
  reviews: ReadonlyArray<SpacedReview>,
  todayKey: string,
  options: OverdueRedistributionOptions = {},
): ReviewMove[] {
  const dailyLimit = Math.max(1, options.dailyLimit ?? OVERDUE_REDISTRIBUTION_DAILY_LIMIT);
  const examByTopic = options.nextExamDateByTopicId ?? new Map<string, string>();

  const overdue = reviews.filter((r) => isOverdue(r, todayKey));
  if (overdue.length === 0) return [];

  const load = new Map<string, number>();
  for (const r of reviews) {
    if (r.completedAt === null && r.dueDate >= todayKey) {
      load.set(r.dueDate, (load.get(r.dueDate) ?? 0) + 1);
    }
  }

  const NO_EXAM = "9999-12-31";
  const sorted = overdue.slice().sort((a, b) => {
    const examCmp = (examByTopic.get(a.topicId) ?? NO_EXAM).localeCompare(
      examByTopic.get(b.topicId) ?? NO_EXAM,
    );
    if (examCmp !== 0) return examCmp;
    const dueCmp = a.dueDate.localeCompare(b.dueDate);
    if (dueCmp !== 0) return dueCmp;
    if (a.intervalDays !== b.intervalDays) return a.intervalDays - b.intervalDays;
    return a.id.localeCompare(b.id);
  });

  // Stages of one topic keep their slots in the order above, but always go D+1 → D+7 → D+15.
  const slotsByTopic = new Map<string, number[]>();
  sorted.forEach((r, index) => {
    slotsByTopic.set(r.topicId, [...(slotsByTopic.get(r.topicId) ?? []), index]);
  });
  for (const slots of slotsByTopic.values()) {
    if (slots.length < 2) continue;
    const stages = slots.map((i) => sorted[i]!).sort((a, b) => a.intervalDays - b.intervalDays);
    slots.forEach((slot, k) => {
      sorted[slot] = stages[k]!;
    });
  }

  const lastDateByTopic = new Map<string, string>();
  const moves: ReviewMove[] = [];
  for (const review of sorted) {
    const previous = lastDateByTopic.get(review.topicId);
    let day = previous && previous >= todayKey ? addDays(previous, 1) : todayKey;
    while ((load.get(day) ?? 0) >= dailyLimit) day = addDays(day, 1);

    load.set(day, (load.get(day) ?? 0) + 1);
    lastDateByTopic.set(review.topicId, day);
    moves.push({ reviewId: review.id, fromDate: review.dueDate, toDate: day });
  }

  // Later stages of the same topic that were not overdue must still come after the moved
  // ones: push them to the next free day when they would land on or before them.
  const maxOverdueStageByTopic = new Map<string, number>();
  for (const r of overdue) {
    maxOverdueStageByTopic.set(
      r.topicId,
      Math.max(maxOverdueStageByTopic.get(r.topicId) ?? 0, r.intervalDays),
    );
  }
  for (const [topicId, lastMovedDate] of lastDateByTopic) {
    const maxOverdueStage = maxOverdueStageByTopic.get(topicId) ?? 0;
    const laterStages = reviews
      .filter(
        (r) =>
          r.topicId === topicId &&
          r.completedAt === null &&
          r.dueDate >= todayKey &&
          r.intervalDays > maxOverdueStage,
      )
      .sort((a, b) => a.intervalDays - b.intervalDays);

    let previous = lastMovedDate;
    for (const review of laterStages) {
      if (review.dueDate > previous) {
        previous = review.dueDate;
        continue;
      }
      load.set(review.dueDate, Math.max(0, (load.get(review.dueDate) ?? 0) - 1));
      let day = addDays(previous, 1);
      while ((load.get(day) ?? 0) >= dailyLimit) day = addDays(day, 1);
      load.set(day, (load.get(day) ?? 0) + 1);
      moves.push({ reviewId: review.id, fromDate: review.dueDate, toDate: day });
      previous = day;
    }
  }

  return moves;
}
