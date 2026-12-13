import type { AttendanceStatus, DayOfWeek } from "../../types/domain";
import type { ClassCardAction } from "../../lib/classCardEngine";

/** Weekdays shown by the weekly grade, Monday first. */
export const GRADE_DAYS: readonly DayOfWeek[] = [1, 2, 3, 4, 5];

/** Vertical scale of the desktop weekly grid. */
export const DESKTOP_PIXELS_PER_HOUR = 68;
export const COLLAPSED_HOUR_PX = 18;

/** What a class card shows for one occurrence (date) of the class. */
export interface ClassCardState {
  attendanceStatus: AttendanceStatus | null;
  locationLink: string | null;
  isPast: boolean;
  action: ClassCardAction | null;
}

/** "Prática Semanal", "Teórica Quinzenal", … */
export function getClassFrequencyLabel(isPractice: boolean, frequency: string): string {
  const kind = isPractice ? "Prática" : "Teórica";
  return frequency === "weekly" ? `${kind} Semanal` : `${kind} Quinzenal`;
}
