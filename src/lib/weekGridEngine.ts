import type { Exam } from "../types/domain";
import { parseDateKey, timeToMinutes } from "./dateUtils";

/** Day of month (1–31) for a `YYYY-MM-DD` date key, in local time. */
export function getDayOfMonth(dateKey: string): number {
  return parseDateKey(dateKey).getDate();
}

/**
 * Groups exams by date for the given week columns, keeping only the requested
 * dates. Each list is sorted by exam time (empty times last).
 */
export function groupExamsByDateKey(
  exams: readonly Exam[],
  dateKeys: readonly string[],
): Map<string, Exam[]> {
  const result = new Map<string, Exam[]>(dateKeys.map((key) => [key, []]));
  for (const exam of exams) {
    result.get(exam.examDate)?.push(exam);
  }
  for (const list of result.values()) {
    list.sort((a, b) => {
      const aMin = a.examTime ? timeToMinutes(a.examTime) : Number.POSITIVE_INFINITY;
      const bMin = b.examTime ? timeToMinutes(b.examTime) : Number.POSITIVE_INFINITY;
      return aMin - bMin;
    });
  }
  return result;
}

/**
 * Vertical offset (px) of the "now" line inside a time grid that spans
 * `[gridStartHour, gridEndHour]`. Returns null when the time is outside the grid.
 */
export function computeNowLineOffset(
  nowMinutes: number,
  gridStartHour: number,
  gridEndHour: number,
  pxPerMinute: number,
): number | null {
  const startMin = gridStartHour * 60;
  const endMin = gridEndHour * 60;
  if (nowMinutes < startMin || nowMinutes > endMin) return null;
  return (nowMinutes - startMin) * pxPerMinute;
}

/** True when a session on `dateKey` ending at `endTime` is already over. */
export function isSessionPast(
  dateKey: string,
  endTime: string,
  todayKey: string,
  nowMinutes: number,
): boolean {
  if (dateKey < todayKey) return true;
  if (dateKey > todayKey) return false;
  return timeToMinutes(endTime) <= nowMinutes;
}
