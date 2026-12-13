import { addDays } from "./dateUtils";
import { isoTimestampToLocalDateKey } from "./studyEngine";
import type { SpacedReview } from "../types/domain";

/**
 * "Sequência de revisão": consecutive days with at least one completed review. Today
 * only adds to the streak; a streak that reached yesterday stays alive until today ends.
 */

export const REVIEW_STREAK_WINDOW_DAYS = 14;

export interface ReviewStreakDay {
  dateKey: string;
  reviewedCount: number;
  isToday: boolean;
}

export interface ReviewStreak {
  current: number;
  best: number;
  reviewedToday: boolean;
  /** The last `windowDays` days, oldest first, ending today. */
  lastDays: ReviewStreakDay[];
}

export function computeReviewStreak(
  reviews: ReadonlyArray<SpacedReview>,
  todayKey: string,
  windowDays = REVIEW_STREAK_WINDOW_DAYS,
): ReviewStreak {
  const countByDay = new Map<string, number>();
  for (const review of reviews) {
    if (review.completedAt === null) continue;
    const day = isoTimestampToLocalDateKey(review.completedAt);
    if (day > todayKey) continue;
    countByDay.set(day, (countByDay.get(day) ?? 0) + 1);
  }

  const reviewedToday = countByDay.has(todayKey);
  let current = 0;
  let cursor = reviewedToday ? todayKey : addDays(todayKey, -1);
  while (countByDay.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  let best = 0;
  for (const day of countByDay.keys()) {
    if (countByDay.has(addDays(day, -1))) continue; // not the start of a run
    let length = 0;
    let runDay = day;
    while (countByDay.has(runDay)) {
      length += 1;
      runDay = addDays(runDay, 1);
    }
    best = Math.max(best, length);
  }

  const lastDays = Array.from({ length: windowDays }, (_, i) => {
    const dateKey = addDays(todayKey, i - (windowDays - 1));
    return {
      dateKey,
      reviewedCount: countByDay.get(dateKey) ?? 0,
      isToday: dateKey === todayKey,
    };
  });

  return { current, best: Math.max(best, current), reviewedToday, lastDays };
}
