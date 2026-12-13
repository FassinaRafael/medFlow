import type { DayOfWeek } from "../types/domain";

const MONTHS_SHORT_PT = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
] as const;

const WEEKDAYS_PT: Record<number, string> = {
  0: "Domingo",
  1: "Segunda-feira",
  2: "Terça-feira",
  3: "Quarta-feira",
  4: "Quinta-feira",
  5: "Sexta-feira",
  6: "Sábado",
};

const WEEKDAYS_SHORT_PT: Record<DayOfWeek, string> = {
  1: "SEG",
  2: "TER",
  3: "QUA",
  4: "QUI",
  5: "SEX",
};

const WEEKDAYS_MEDIUM_PT: Record<DayOfWeek, string> = {
  1: "Segunda",
  2: "Terça",
  3: "Quarta",
  4: "Quinta",
  5: "Sexta",
};

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 12, 0, 0, 0);
}

export function addDays(dateKey: string, days: number): string {
  const base = parseDateKey(dateKey);
  base.setDate(base.getDate() + days);
  return toDateKey(base);
}

export function diffCalendarDays(fromKey: string, toKey: string): number {
  const from = parseDateKey(fromKey);
  const to = parseDateKey(toKey);
  const msPerDay = 86_400_000;
  return Math.round((to.getTime() - from.getTime()) / msPerDay);
}

export function formatShortPtDate(dateKey: string): string {
  const d = parseDateKey(dateKey);
  const day = pad2(d.getDate());
  const month = MONTHS_SHORT_PT[d.getMonth()] ?? "Jan";
  return `${day} ${month}`;
}

export function formatDayMonthNumeric(dateKey: string): string {
  const d = parseDateKey(dateKey);
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`;
}

export function formatFullPtDate(date: Date): string {
  const weekday = WEEKDAYS_PT[date.getDay()] ?? "Segunda-feira";
  const day = date.getDate();
  const month = MONTHS_SHORT_PT[date.getMonth()] ?? "Jan";
  return `${weekday}, ${day} ${month}`;
}

export function getIsoWeekday(date: Date): number {
  const day = date.getDay();
  return day === 0 ? 7 : day;
}

export function getWeekdayName(day: DayOfWeek): string {
  return WEEKDAYS_PT[day] ?? "Segunda-feira";
}

export function getWeekdayMediumName(day: DayOfWeek): string {
  return WEEKDAYS_MEDIUM_PT[day];
}

export function getWeekdayShortLabel(day: DayOfWeek): string {
  return WEEKDAYS_SHORT_PT[day];
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

export function formatDurationPt(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours > 0 && mins > 0) {
    return `${hours}h${pad2(mins)} livres`;
  }
  if (hours > 0) {
    return `${hours}h livres`;
  }
  return `${mins}min livres`;
}

export function formatCompactDuration(minutes: number): string {
  const safe = Math.max(0, minutes);
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${hours}h${pad2(mins)}`;
}

export function buildGoogleMapsSearchUrl(locationName: string, address?: string): string {
  const query = address && address.trim().length > 0 ? `${locationName}, ${address}` : locationName;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** Milliseconds until the next multiple of `intervalMs` on the wall clock (e.g. the next full minute). */
export function msUntilNextBoundary(date: Date, intervalMs: number): number {
  const elapsed = date.getTime() % intervalMs;
  return intervalMs - elapsed;
}
