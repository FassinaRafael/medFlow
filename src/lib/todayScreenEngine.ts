import type { SubjectAttendanceStats } from "./attendanceEngine";
import { minutesToTime, timeToMinutes } from "./dateUtils";

/** Pure display rules for the Today screen. */

export type TodayGuideBanner = "demo" | "gettingStarted" | "localMode" | null;

/** At most one guide banner at a time: demo, then getting started, then local mode. */
export function pickGuideBanner(input: {
  isDemo: boolean;
  showGettingStarted: boolean;
  showLocalMode: boolean;
}): TodayGuideBanner {
  if (input.isDemo) return "demo";
  if (input.showGettingStarted) return "gettingStarted";
  if (input.showLocalMode) return "localMode";
  return null;
}

/** "Pode faltar mais N vezes" only when attendance is at risk. */
export function shouldShowAbsenceAllowance(
  statusVariant: SubjectAttendanceStats["statusVariant"],
): boolean {
  return statusVariant !== "neutral";
}

const EARLIEST_START = 8 * 60;
const LATEST_END = 23 * 60 + 45;
const SUGGESTED_LENGTH = 120;

/**
 * Planner window offered from an empty timeline: next quarter hour (not before
 * 08:00), up to two hours, ending by 23:45. `null` once the day is over.
 */
export function suggestPlannerWindow(
  currentMinutes: number,
): { startTime: string; endTime: string } | null {
  const start = Math.max(EARLIEST_START, Math.ceil(currentMinutes / 15) * 15);
  const end = Math.min(LATEST_END, start + SUGGESTED_LENGTH);
  if (end <= start) return null;
  return { startTime: minutesToTime(start), endTime: minutesToTime(end) };
}

export function isTimelineBlockPast(
  endTime: string,
  currentMinutes: number,
  isToday: boolean,
): boolean {
  return isToday && timeToMinutes(endTime) <= currentMinutes;
}

/** `pending` counts every review due up to today, overdue ones included. */
export function describeReviewCounts(pending: number, overdue: number): string {
  if (pending === 0) return "Nada para revisar hoje";
  const late = Math.min(overdue, pending);
  const dueToday = pending - late;
  const lateLabel = `${late} ${late === 1 ? "atrasada" : "atrasadas"}`;
  if (late === 0) return `${dueToday} para hoje`;
  if (dueToday === 0) return lateLabel;
  return `${dueToday} para hoje · ${lateLabel}`;
}
