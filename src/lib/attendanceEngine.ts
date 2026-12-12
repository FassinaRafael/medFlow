import type { AttendanceStatus, ClassAttendance, Subject } from "../types/domain";

export const DEFAULT_MAX_ABSENCES = 6;

export type AttendanceAlertVariant = "neutral" | "warning" | "error";

export interface SubjectAttendanceStats {
  presences: number;
  absences: number;
  totalRecorded: number;
  maxAbsences: number;
  remaining: number;
  usagePercent: number;
  statusVariant: AttendanceAlertVariant;
}

export function getSubjectMaxAbsences(subject?: Pick<Subject, "maxAbsences">): number {
  const raw = subject?.maxAbsences;
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 1) {
    return DEFAULT_MAX_ABSENCES;
  }
  return Math.min(60, Math.round(raw));
}

export function computeSubjectAttendanceStats(
  subject: Pick<Subject, "id" | "maxAbsences"> | undefined,
  records: ClassAttendance[],
): SubjectAttendanceStats {
  const filtered = subject ? records.filter((r) => r.subjectId === subject.id) : records;

  let presences = 0;
  let absences = 0;

  for (const record of filtered) {
    if (record.status === "present") {
      presences += 1;
    } else if (record.status === "absent") {
      absences += 1;
    }
  }

  const maxAbsences = getSubjectMaxAbsences(subject);
  const remaining = Math.max(0, maxAbsences - absences);
  const usagePercent = Math.min(100, Math.round((absences / maxAbsences) * 100));

  let statusVariant: AttendanceAlertVariant = "neutral";
  if (absences >= maxAbsences) {
    statusVariant = "error";
  } else if (usagePercent >= 70) {
    statusVariant = "warning";
  }

  return {
    presences,
    absences,
    totalRecorded: presences + absences,
    maxAbsences,
    remaining,
    usagePercent,
    statusVariant,
  };
}

/** Short pt-BR copy answering "can I still skip this class?". */
export function describeAbsenceAllowance(
  stats: Pick<SubjectAttendanceStats, "remaining" | "statusVariant">,
): string {
  if (stats.remaining <= 0) return "Limite de faltas atingido";
  if (stats.remaining === 1) return "Pode faltar mais 1 vez";
  return `Pode faltar mais ${stats.remaining} vezes`;
}

export function getAttendanceForOccurrence(
  records: ClassAttendance[],
  classId: string,
  dateKey: string,
): AttendanceStatus | null {
  const match = records.find((r) => r.classId === classId && r.dateKey === dateKey);
  return match?.status ?? null;
}

export function sortAttendanceHistory(records: ClassAttendance[]): ClassAttendance[] {
  return records.slice().sort((a, b) => {
    const byDate = b.dateKey.localeCompare(a.dateKey);
    if (byDate !== 0) return byDate;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}
