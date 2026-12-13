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
const LATEST_START = 23 * 60 + 15;
const LATEST_END = 23 * 60 + 45;
const SUGGESTED_LENGTH = 120;

/** Planner window offered from an empty timeline: next quarter hour, up to two hours. */
export function suggestPlannerWindow(currentMinutes: number): {
  startTime: string;
  endTime: string;
} {
  const nextQuarter = Math.ceil(currentMinutes / 15) * 15;
  const start = Math.min(LATEST_START, Math.max(EARLIEST_START, nextQuarter));
  const end = Math.min(LATEST_END, start + SUGGESTED_LENGTH);
  return { startTime: minutesToTime(start), endTime: minutesToTime(end) };
}

export function isTimelineBlockPast(
  endTime: string,
  currentMinutes: number,
  isToday: boolean,
): boolean {
  return isToday && timeToMinutes(endTime) <= currentMinutes;
}

export function describeReviewCounts(pending: number, overdue: number): string {
  if (pending === 0) return "Nada para revisar hoje";
  const base = `${pending} para hoje`;
  if (overdue <= 0) return base;
  return `${base} · ${overdue} ${overdue === 1 ? "atrasada" : "atrasadas"}`;
}
