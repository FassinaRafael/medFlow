import type { AttendanceStatus, PracticeLocation } from "../types/domain";
import { buildGoogleMapsSearchUrl, diffCalendarDays, timeToMinutes } from "./dateUtils";
import { formatMinutesBrief, type WindowOccupancyResult } from "./freeWindowEngine";

/** Minutes before the start when attendance can already be recorded. */
export const ATTENDANCE_LEAD_MINUTES = 15;
/** Past classes keep asking for attendance only for this many days. */
export const ATTENDANCE_PROMPT_DAYS = 7;

export type ClassCardAction = "attendance" | "field_note" | "directions";

export interface ClassCardActionInput {
  dateKey: string;
  todayKey: string;
  nowMinutes: number;
  startTime: string;
  isPractice: boolean;
  attendanceStatus: AttendanceStatus | null;
  hasLocationLink: boolean;
  isReadOnly: boolean;
}

/**
 * The single shortcut shown on a class card, by moment:
 * - started (or about to) without attendance, up to 7 days back → record attendance;
 * - practice already started with attendance → write a field note;
 * - later today with a known location → open directions;
 * - otherwise nothing (the card itself opens the details).
 */
export function resolveClassCardAction(input: ClassCardActionInput): ClassCardAction | null {
  if (input.isReadOnly) return null;
  const isToday = input.dateKey === input.todayKey;
  const isPastDay = input.dateKey < input.todayKey;
  const hasStarted =
    isPastDay ||
    (isToday && input.nowMinutes >= timeToMinutes(input.startTime) - ATTENDANCE_LEAD_MINUTES);

  const isRecent = diffCalendarDays(input.dateKey, input.todayKey) < ATTENDANCE_PROMPT_DAYS;
  if (hasStarted && isRecent && input.attendanceStatus === null) return "attendance";
  if (hasStarted && input.isPractice) return "field_note";
  if (isToday && !hasStarted && input.hasLocationLink) return "directions";
  return null;
}

/** Link to open a practice location in maps, or null when nothing is known about it. */
export function getLocationMapsLink(location: PracticeLocation | undefined): string | null {
  if (!location) return null;
  if (location.mapsUrl.trim()) return location.mapsUrl.trim();
  if (!location.name.trim() && !location.address.trim()) return null;
  return buildGoogleMapsSearchUrl(location.name, location.address);
}

export interface WindowOccupancySummary {
  /** 0–100, share of the window already planned. */
  percent: number;
  label: string;
}

/** Copy and fill level for the occupancy bar of a free window. */
export function summarizeWindowOccupancy(
  occupancy: Pick<WindowOccupancyResult, "totalMinutes" | "occupiedMinutes" | "freeMinutes">,
): WindowOccupancySummary {
  const { totalMinutes, occupiedMinutes, freeMinutes } = occupancy;
  if (totalMinutes <= 0) return { percent: 0, label: "Sem tempo livre" };
  const percent = Math.min(100, Math.round((occupiedMinutes / totalMinutes) * 100));
  if (occupiedMinutes <= 0) return { percent: 0, label: `${formatMinutesBrief(totalMinutes)} livres` };
  if (freeMinutes <= 0) return { percent: 100, label: "Janela planejada" };
  return {
    percent,
    label: `${formatMinutesBrief(freeMinutes)} livres de ${formatMinutesBrief(totalMinutes)}`,
  };
}
