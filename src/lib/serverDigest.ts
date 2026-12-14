import type { ClassAttendance, Exam, SpacedReview, StudyTopic, Subject } from "../types/domain";
import {
  buildDigestNotification,
  DEFAULT_DIGEST_PREFS,
  isValidDigestTime,
  type DigestNotification,
  type DigestPrefs,
} from "./digestScheduler";
import { buildDailyDigest } from "./reminderEngine";

/**
 * Entry point bundled into the `send-daily-digest` Edge Function: maps
 * Postgres rows (snake_case) to domain types and composes a user's digest.
 * Pure; the app also uses the prefs mappers.
 */

export {
  DEFAULT_DIGEST_PREFS,
  isDigestDue,
  localClock,
  pickActiveSemesterId,
  type DigestNotification,
  type DigestPrefs,
  type SemesterRow,
} from "./digestScheduler";

type Row = Record<string, unknown>;

const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : v == null ? fallback : String(v));
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === "boolean" ? v : fallback);
/** DATE columns may come back as "YYYY-MM-DD" or with a time part. */
const dateKey = (v: unknown): string => str(v).slice(0, 10);

export function subjectFromRow(r: Row): Subject {
  return {
    id: str(r.id),
    semesterId: str(r.semester_id),
    name: str(r.name),
    professor: str(r.professor),
    colorToken: r.color_token === "practice" ? "practice" : "theory",
    targetTopicsCount: num(r.target_topics_count) ?? 10,
    maxAbsences: num(r.max_absences),
  };
}

export function examFromRow(r: Row): Exam {
  return {
    id: str(r.id),
    semesterId: str(r.semester_id),
    subjectId: str(r.subject_id),
    title: str(r.title),
    examDate: dateKey(r.exam_date),
    examTime: str(r.exam_time),
    room: str(r.room),
  };
}

export function topicFromRow(r: Row): StudyTopic {
  return {
    id: str(r.id),
    semesterId: str(r.semester_id),
    subjectId: str(r.subject_id),
    examId: r.exam_id ? str(r.exam_id) : null,
    title: str(r.title),
    studiedAt: dateKey(r.studied_at),
  };
}

export function reviewFromRow(r: Row): SpacedReview {
  const interval = num(r.interval_days);
  return {
    id: str(r.id),
    semesterId: str(r.semester_id),
    topicId: str(r.topic_id),
    intervalDays: interval === 7 || interval === 15 ? interval : 1,
    dueDate: dateKey(r.due_date),
    completedAt: r.completed_at == null ? null : str(r.completed_at),
  };
}

export function attendanceFromRow(r: Row): ClassAttendance {
  return {
    id: str(r.id),
    semesterId: str(r.semester_id),
    subjectId: str(r.subject_id),
    classId: str(r.class_id),
    dateKey: dateKey(r.date_key),
    status: r.status === "absent" ? "absent" : "present",
    updatedAt: str(r.updated_at),
  };
}

export function digestPrefsFromRow(r: Row | null | undefined): DigestPrefs {
  if (!r) return DEFAULT_DIGEST_PREFS;
  const time = str(r.digest_time);
  return {
    digestEnabled: bool(r.digest_enabled, DEFAULT_DIGEST_PREFS.digestEnabled),
    digestTime: isValidDigestTime(time) ? time : DEFAULT_DIGEST_PREFS.digestTime,
    includeExams: bool(r.include_exams, DEFAULT_DIGEST_PREFS.includeExams),
    includeAbsences: bool(r.include_absences, DEFAULT_DIGEST_PREFS.includeAbsences),
    includeReviews: bool(r.include_reviews, DEFAULT_DIGEST_PREFS.includeReviews),
  };
}

export function digestPrefsToRow(userId: string, prefs: DigestPrefs, nowIso: string): Row {
  return {
    user_id: userId,
    digest_enabled: prefs.digestEnabled,
    digest_time: prefs.digestTime,
    include_exams: prefs.includeExams,
    include_absences: prefs.includeAbsences,
    include_reviews: prefs.includeReviews,
    updated_at: nowIso,
  };
}

export interface UserDigestRows {
  subjects: Row[];
  exams: Row[];
  topics: Row[];
  reviews: Row[];
  attendance: Row[];
}

/** Composes the user's notification for `todayKey` (their local date), or null if nothing to say. */
export function composeUserDigest(
  rows: UserDigestRows,
  todayKey: string,
  prefs: DigestPrefs,
): DigestNotification | null {
  const subjects = rows.subjects.map(subjectFromRow);
  const digest = buildDailyDigest({
    todayKey,
    subjects,
    exams: rows.exams.map(examFromRow),
    topics: rows.topics.map(topicFromRow),
    reviews: rows.reviews.map(reviewFromRow),
    attendance: rows.attendance.map(attendanceFromRow),
  });
  const names = new Map(subjects.map((s) => [s.id, s.name]));
  return buildDigestNotification(digest, (id) => names.get(id), prefs);
}
