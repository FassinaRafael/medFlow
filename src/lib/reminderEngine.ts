import type { ClassAttendance, Exam, SpacedReview, StudyTopic, Subject } from "../types/domain";
import { computeSubjectAttendanceStats } from "./attendanceEngine";
import { formatDayMonthNumeric } from "./dateUtils";
import { computeExamReadiness, getDaysUntilExam, getPendingReviewsCount } from "./studyEngine";

/**
 * Daily digest: what deserves the student's attention today (exams close by,
 * absence limits, overdue reviews). Pure, so it can later feed push
 * notifications computed on the server with the same rules.
 */

/** Exams up to this many days ahead (inclusive) are flagged. */
export const EXAM_ALERT_WINDOW_DAYS = 7;

export type DigestItem =
  | {
      kind: "exam";
      examId: string;
      subjectId: string;
      title: string;
      examDate: string;
      examTime: string;
      daysLeft: number;
      overdueTopics: number;
    }
  | {
      kind: "absences";
      subjectId: string;
      absences: number;
      maxAbsences: number;
      remaining: number;
      limitReached: boolean;
    }
  | { kind: "overdueReviews"; count: number; oldestDueDate: string };

export interface DailyDigest {
  items: DigestItem[];
  /** Pending reviews due up to today; drives the app icon badge. */
  badgeCount: number;
  /** Stable key of the digest content, used to remember a dismissal. */
  signature: string;
}

export interface DailyDigestInput {
  todayKey: string;
  exams: Exam[];
  subjects: Subject[];
  topics: StudyTopic[];
  reviews: SpacedReview[];
  attendance: ClassAttendance[];
}

function rankItem(item: DigestItem): number {
  switch (item.kind) {
    case "exam":
      return item.daysLeft <= 1 ? 0 : 2;
    case "absences":
      return item.limitReached ? 1 : 3;
    case "overdueReviews":
      return 4;
  }
}

function itemKey(item: DigestItem): string {
  switch (item.kind) {
    case "exam":
      return `exam:${item.examId}:${item.daysLeft}:${item.overdueTopics}`;
    case "absences":
      return `abs:${item.subjectId}:${item.remaining}`;
    case "overdueReviews":
      return `rev:${item.count}`;
  }
}

export function buildDailyDigest(input: DailyDigestInput): DailyDigest {
  const { todayKey, exams, subjects, topics, reviews, attendance } = input;
  const items: DigestItem[] = [];

  for (const exam of exams) {
    const daysLeft = getDaysUntilExam(exam.examDate, todayKey);
    if (daysLeft < 0 || daysLeft > EXAM_ALERT_WINDOW_DAYS) continue;
    const readiness = computeExamReadiness(exam, topics, reviews, todayKey);
    items.push({
      kind: "exam",
      examId: exam.id,
      subjectId: exam.subjectId,
      title: exam.title,
      examDate: exam.examDate,
      examTime: exam.examTime,
      daysLeft,
      overdueTopics: readiness.overdueTopics,
    });
  }

  for (const subject of subjects) {
    const stats = computeSubjectAttendanceStats(subject, attendance);
    if (stats.statusVariant === "neutral") continue;
    items.push({
      kind: "absences",
      subjectId: subject.id,
      absences: stats.absences,
      maxAbsences: stats.maxAbsences,
      remaining: stats.remaining,
      limitReached: stats.statusVariant === "error",
    });
  }

  const overdue = reviews
    .filter((r) => r.completedAt === null && r.dueDate < todayKey)
    .map((r) => r.dueDate)
    .sort();
  if (overdue.length > 0) {
    items.push({ kind: "overdueReviews", count: overdue.length, oldestDueDate: overdue[0]! });
  }

  items.sort((a, b) => {
    const rank = rankItem(a) - rankItem(b);
    if (rank !== 0) return rank;
    if (a.kind === "exam" && b.kind === "exam") return a.examDate.localeCompare(b.examDate);
    if (a.kind === "absences" && b.kind === "absences") return a.remaining - b.remaining;
    return 0;
  });

  return {
    items,
    badgeCount: getPendingReviewsCount(reviews, todayKey),
    signature: items.length === 0 ? "" : `${todayKey}|${items.map(itemKey).join("|")}`,
  };
}

function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

/** pt-BR copy for one digest item (also reusable as notification text). */
export function describeDigestItem(
  item: DigestItem,
  subjectName: string | undefined,
): { title: string; detail: string } {
  switch (item.kind) {
    case "exam": {
      const label = subjectName ? `${subjectName} · ${item.title}` : item.title;
      const when =
        item.daysLeft === 0 ? "hoje" : item.daysLeft === 1 ? "amanhã" : `em ${item.daysLeft} dias`;
      const time = item.examTime ? `às ${item.examTime}` : "";
      const dateTime =
        item.daysLeft <= 1 ? time : [formatDayMonthNumeric(item.examDate), time].filter(Boolean).join(" ");
      const readiness =
        item.overdueTopics > 0
          ? plural(item.overdueTopics, "tema com revisão atrasada", "temas com revisão atrasada")
          : "";
      const detail =
        item.daysLeft <= 1 && readiness ? readiness : [dateTime, readiness].filter(Boolean).join(" · ");
      return { title: `Prova ${when}: ${label}`, detail };
    }
    case "absences": {
      const name = subjectName ?? "Disciplina";
      const status = item.limitReached
        ? "limite de faltas atingido"
        : item.remaining === 1
          ? "pode faltar mais 1 vez"
          : `pode faltar mais ${item.remaining} vezes`;
      return {
        title: `${name}: ${status}`,
        detail: `${item.absences} de ${item.maxAbsences} faltas usadas`,
      };
    }
    case "overdueReviews":
      return {
        title: plural(item.count, "revisão atrasada", "revisões atrasadas"),
        detail: `A mais antiga venceu em ${formatDayMonthNumeric(item.oldestDueDate)}`,
      };
  }
}
