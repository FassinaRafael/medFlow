import { describeDigestItem, type DailyDigest } from "./reminderEngine";

/**
 * Pure rules for the scheduled daily digest push (reminders phase 3): when a
 * user is due and what the notification says. Bundled into the
 * `send-daily-digest` Edge Function (see scripts/build-function-engine.mjs).
 */

export const DEFAULT_TIME_ZONE = "America/Sao_Paulo";

/** After the chosen time, a missed run can still send for this long (never past midnight). */
export const DIGEST_CATCH_UP_MINUTES = 180;

export interface DigestPrefs {
  digestEnabled: boolean;
  /** Local "HH:mm". */
  digestTime: string;
  includeExams: boolean;
  includeAbsences: boolean;
  includeReviews: boolean;
}

export const DEFAULT_DIGEST_PREFS: DigestPrefs = {
  digestEnabled: true,
  digestTime: "07:00",
  includeExams: true,
  includeAbsences: true,
  includeReviews: true,
};

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidDigestTime(value: string): boolean {
  return TIME_PATTERN.test(value);
}

function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** Wall-clock date and minutes-of-day in `timeZone` at `nowMs`. */
export function localClock(
  nowMs: number,
  timeZone: string,
): { dateKey: string; minutes: number; timeZone: string } {
  const zone = isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(nowMs));
  const get = (type: Intl.DateTimeFormatPartTypes): string => parts.find((p) => p.type === type)?.value ?? "00";
  return {
    dateKey: `${get("year")}-${get("month")}-${get("day")}`,
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
    timeZone: zone,
  };
}

export function isDigestDue(localMinutes: number, digestTime: string): boolean {
  const match = TIME_PATTERN.exec(digestTime);
  if (!match) return false;
  const start = Number(match[1]) * 60 + Number(match[2]);
  const end = Math.min(start + DIGEST_CATCH_UP_MINUTES, 24 * 60);
  return localMinutes >= start && localMinutes < end;
}

export interface SemesterRow {
  id: string;
  is_active: boolean;
  is_archived: boolean;
  created_at: string;
}

export function pickActiveSemesterId(semesters: SemesterRow[]): string | null {
  const open = semesters.filter((s) => !s.is_archived);
  const active = open.find((s) => s.is_active);
  if (active) return active.id;
  const newest = open.slice().sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  return newest?.id ?? null;
}

export interface DigestNotification {
  title: string;
  body: string;
  url: string;
  tag: string;
}

function reviewsLine(pending: number, overdue: number): string | null {
  if (pending <= 0) return null;
  if (overdue > 0) {
    return `${pending} ${pending === 1 ? "revisão pendente" : "revisões pendentes"} (${overdue} ${overdue === 1 ? "atrasada" : "atrasadas"})`;
  }
  return `${pending} ${pending === 1 ? "revisão para hoje" : "revisões para hoje"}`;
}

/**
 * One notification per day: the most urgent exam/absence item is the title,
 * the others and a review summary go in the body. Never includes note content.
 */
export function buildDigestNotification(
  digest: DailyDigest,
  subjectName: (subjectId: string) => string | undefined,
  prefs: DigestPrefs,
): DigestNotification | null {
  const lines: string[] = [];
  let overdue = 0;
  for (const item of digest.items) {
    if (item.kind === "overdueReviews") {
      overdue = item.count;
      continue;
    }
    if (item.kind === "exam" && !prefs.includeExams) continue;
    if (item.kind === "absences" && !prefs.includeAbsences) continue;
    lines.push(describeDigestItem(item, subjectName(item.subjectId)).title);
  }
  const reviews = prefs.includeReviews ? reviewsLine(digest.badgeCount, overdue) : null;

  let title: string;
  let bodyParts: string[];
  if (lines.length > 0) {
    title = lines[0]!;
    bodyParts = [...lines.slice(1), ...(reviews ? [reviews] : [])];
  } else if (reviews) {
    title = "Revisões de hoje";
    bodyParts = [reviews];
  } else {
    return null;
  }

  return {
    title,
    body: bodyParts.length > 0 ? bodyParts.join(" · ") : "Abra o MedFlow para ver os detalhes.",
    url: "/?tab=hoje",
    tag: "medflow-digest",
  };
}
