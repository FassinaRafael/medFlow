import { EXAM_ALERT_WINDOW_DAYS, type DigestItem } from "./reminderEngine";

/**
 * "Atenção hoje" on Today: exams close by and absence limits. Overdue reviews
 * stay out (the reviews card shows them); push and badge keep the full digest.
 * A dismissal lasts for the day and only breaks when an item is new or worse.
 */

export type TodayAlertItem = Exclude<DigestItem, { kind: "overdueReviews" }>;

export interface DigestDismissal {
  dateKey: string;
  /** Item identity → severity at the time of dismissal. */
  severities: Record<string, number>;
}

export function selectTodayAlertItems(items: DigestItem[]): TodayAlertItem[] {
  return items.filter((item): item is TodayAlertItem => item.kind !== "overdueReviews");
}

function identity(item: TodayAlertItem): string {
  return item.kind === "exam" ? `exam:${item.examId}` : `abs:${item.subjectId}`;
}

function severity(item: TodayAlertItem): number {
  // Absences: more absences or a lower limit (fewer remaining) both count as worse.
  return item.kind === "exam"
    ? EXAM_ALERT_WINDOW_DAYS - item.daysLeft
    : item.absences - item.remaining;
}

export function buildDigestDismissal(items: TodayAlertItem[], todayKey: string): DigestDismissal {
  const severities: Record<string, number> = {};
  for (const item of items) severities[identity(item)] = severity(item);
  return { dateKey: todayKey, severities };
}

export function isDigestDismissed(
  items: TodayAlertItem[],
  dismissal: DigestDismissal | null,
  todayKey: string,
): boolean {
  if (items.length === 0) return true;
  if (!dismissal || dismissal.dateKey !== todayKey) return false;
  return items.every((item) => {
    const stored = dismissal.severities[identity(item)];
    return stored !== undefined && severity(item) <= stored;
  });
}

export function serializeDigestDismissal(dismissal: DigestDismissal): string {
  return JSON.stringify(dismissal);
}

export function parseDigestDismissal(raw: string | null): DigestDismissal | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const { dateKey, severities } = value as Record<string, unknown>;
    if (typeof dateKey !== "string" || typeof severities !== "object" || severities === null) {
      return null;
    }
    const clean: Record<string, number> = {};
    for (const [key, level] of Object.entries(severities)) {
      if (typeof level === "number") clean[key] = level;
    }
    return { dateKey, severities: clean };
  } catch {
    return null;
  }
}
