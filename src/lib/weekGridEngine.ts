import type { Exam, WeekParity } from "../types/domain";
import {
  addDays,
  diffCalendarDays,
  formatShortPtDate,
  getIsoWeekday,
  parseDateKey,
  timeToMinutes,
} from "./dateUtils";

/** Monday (`YYYY-MM-DD`) of the ISO week that contains `dateKey`. */
export function getMondayKey(dateKey: string): string {
  return addDays(dateKey, 1 - getIsoWeekday(parseDateKey(dateKey)));
}

/**
 * Monday of the week the grid opens on: the current week on weekdays, the
 * upcoming one on Saturday/Sunday (the weekend has no classes to show).
 */
export function getAnchorMondayKey(todayKey: string): string {
  const isWeekend = getIsoWeekday(parseDateKey(todayKey)) > 5;
  return addDays(getMondayKey(todayKey), isWeekend ? 7 : 0);
}

export interface ViewedWeek {
  mondayKey: string;
  /** Monday to Friday date keys. */
  dateKeys: string[];
  parity: WeekParity;
  /** True for the week the grid opens on (offset 0). */
  isAnchorWeek: boolean;
}

/**
 * Resolves the week shown `weekOffset` weeks away from the anchor week.
 * `currentWeekParity` is the parity of the calendar week containing today
 * (already including any manual override), so every other week alternates from it.
 */
export function resolveViewedWeek(
  todayKey: string,
  currentWeekParity: WeekParity,
  weekOffset: number,
): ViewedWeek {
  const todayMonday = getMondayKey(todayKey);
  const mondayKey = addDays(getAnchorMondayKey(todayKey), weekOffset * 7);
  const weeksFromToday = Math.round(diffCalendarDays(todayMonday, mondayKey) / 7);
  const parity =
    Math.abs(weeksFromToday) % 2 === 0
      ? currentWeekParity
      : currentWeekParity === "week_a"
        ? "week_b"
        : "week_a";
  return {
    mondayKey,
    dateKeys: [0, 1, 2, 3, 4].map((d) => addDays(mondayKey, d)),
    parity,
    isAnchorWeek: weekOffset === 0,
  };
}

/** Week offset (relative to the anchor week) of the week that contains `dateKey`. */
export function computeWeekOffsetForDate(todayKey: string, dateKey: string): number {
  return Math.round(
    diffCalendarDays(getAnchorMondayKey(todayKey), getMondayKey(dateKey)) / 7,
  );
}

function formatDayMonth(dateKey: string): string {
  const [, month] = formatShortPtDate(dateKey).split(" ");
  return `${getDayOfMonth(dateKey)} ${month}`;
}

/** Monday–Friday range label, e.g. "14 – 18 Dez" or "29 Dez – 2 Jan". */
export function formatWeekRangeLabel(mondayKey: string): string {
  const fridayKey = addDays(mondayKey, 4);
  const sameMonth = mondayKey.slice(0, 7) === fridayKey.slice(0, 7);
  return sameMonth
    ? `${getDayOfMonth(mondayKey)} – ${formatDayMonth(fridayKey)}`
    : `${formatDayMonth(mondayKey)} – ${formatDayMonth(fridayKey)}`;
}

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
