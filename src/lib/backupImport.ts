import { z } from "zod";
import type {
  ChecklistState,
  ClassAttendance,
  ClassSession,
  Exam,
  FieldNote,
  FreeWindowBlock,
  PracticeLocation,
  SpacedReview,
  StudyTopic,
  Subject,
  Semester,
} from "../types/domain";
import type { LocalSnapshot } from "./cloudSync";

/** Backup files above this size are refused before parsing. */
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const hhmm = z.string().regex(/^\d{2}:\d{2}$/);
const id = z.string().min(1);
const dayOfWeek = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]);

const semesterSchema: z.ZodType<Semester> = z.object({
  id,
  name: z.string(),
  shortName: z.string(),
  code: z.string(),
  subgroup: z.string(),
  weekAStartDate: dateKey,
  isActive: z.boolean(),
  isArchived: z.boolean(),
  createdAt: z.string(),
});

const practiceLocationSchema: z.ZodType<PracticeLocation> = z.object({
  id,
  name: z.string(),
  address: z.string(),
  mapsUrl: z.string(),
  defaultChecklist: z.array(z.string()),
});

const subjectSchema: z.ZodType<Subject> = z.object({
  id,
  semesterId: id,
  name: z.string(),
  professor: z.string(),
  colorToken: z.enum(["theory", "practice"]),
  targetTopicsCount: z.number(),
  maxAbsences: z.number().optional(),
});

const classSchema: z.ZodType<ClassSession> = z.object({
  id,
  semesterId: id,
  subjectId: id,
  locationId: id.nullable(),
  dayOfWeek,
  startTime: hhmm,
  endTime: hhmm,
  classType: z.enum(["theory", "practice"]),
  groupLabel: z.string(),
  frequency: z.enum(["weekly", "week_a", "week_b"]),
  roomOrObs: z.string(),
  professorOverride: z.string().optional(),
});

const checklistSchema: z.ZodType<ChecklistState> = z.object({
  id,
  classId: id,
  dateKey,
  checkedItems: z.array(z.string()),
});

const attendanceSchema: z.ZodType<ClassAttendance> = z.object({
  id,
  semesterId: id,
  subjectId: id,
  classId: id,
  dateKey,
  status: z.enum(["present", "absent"]),
  updatedAt: z.string(),
});

const examSchema: z.ZodType<Exam> = z.object({
  id,
  semesterId: id,
  subjectId: id,
  title: z.string(),
  examDate: dateKey,
  examTime: z.string(),
  room: z.string(),
});

const studyTopicSchema: z.ZodType<StudyTopic> = z.object({
  id,
  semesterId: id,
  subjectId: id,
  examId: id
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  title: z.string(),
  studiedAt: dateKey,
});

const reviewSchema: z.ZodType<SpacedReview> = z.object({
  id,
  semesterId: id,
  topicId: id,
  intervalDays: z.union([z.literal(1), z.literal(7), z.literal(15)]),
  dueDate: dateKey,
  completedAt: z.string().nullable(),
});

const fieldNoteSchema: z.ZodType<FieldNote> = z.object({
  id,
  semesterId: id,
  subjectId: id.nullable(),
  locationId: id.nullable(),
  title: z.string(),
  content: z.string(),
  tags: z.array(z.string()),
  researchLater: z.boolean(),
  createdAt: z.string(),
  practiceDate: z
    .string()
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  needsReview: z
    .boolean()
    .optional()
    .transform((v) => v ?? false),
});

const freeWindowBlockSchema: z.ZodType<FreeWindowBlock> = z.object({
  id,
  semesterId: id,
  dayOfWeek,
  startTime: hhmm,
  endTime: hhmm,
  category: z.enum(["study", "review", "workout", "personal", "custom"]),
  title: z.string(),
  recurrence: z.enum(["once", "week_a", "week_b", "weekly"]),
  dateKey: dateKey.nullable(),
  subjectId: id.nullable(),
  studyFormat: z.enum(["theory", "questions", "summary", "flashcards"]).nullable(),
  examId: id.nullable(),
  reviewId: id.nullable(),
  subtypeLabel: z.string(),
  notes: z.string(),
  completedDates: z.array(z.string()),
  loggedMinutes: z.number(),
  focusLogs: z.record(z.number()).optional(),
  createdAt: z.string(),
});

const backupFileSchema = z.object({
  version: z.literal(1),
  exportedAt: z.string(),
  data: z.object({
    semesters: z.array(semesterSchema),
    practiceLocations: z.array(practiceLocationSchema),
    subjects: z.array(subjectSchema),
    classes: z.array(classSchema),
    checklistStates: z.array(checklistSchema),
    classAttendance: z.array(attendanceSchema).default([]),
    exams: z.array(examSchema),
    studyTopics: z.array(studyTopicSchema),
    reviews: z.array(reviewSchema),
    fieldNotes: z.array(fieldNoteSchema),
    freeWindowBlocks: z.array(freeWindowBlockSchema).default([]),
  }),
});

export interface ParsedBackup {
  exportedAt: string;
  snapshot: LocalSnapshot;
}

export type BackupParseResult = { ok: true; backup: ParsedBackup } | { ok: false; error: string };

/** Ids referenced by a row that must exist elsewhere in the same backup. */
function findBrokenReference(data: LocalSnapshot): string | null {
  const semesterIds = new Set(data.semesters.map((s) => s.id));
  const subjectIds = new Set(data.subjects.map((s) => s.id));
  const examIds = new Set(data.exams.map((e) => e.id));
  const topicIds = new Set(data.studyTopics.map((t) => t.id));

  const scoped: ReadonlyArray<readonly [string, ReadonlyArray<{ semesterId: string }>]> = [
    ["disciplinas", data.subjects],
    ["aulas", data.classes],
    ["provas", data.exams],
    ["temas", data.studyTopics],
    ["revisões", data.reviews],
    ["anotações", data.fieldNotes],
    ["blocos de estudo", data.freeWindowBlocks],
    ["presenças", data.classAttendance ?? []],
  ];
  for (const [label, rows] of scoped) {
    if (rows.some((row) => !semesterIds.has(row.semesterId))) {
      return `há ${label} ligadas a um período que não está no arquivo`;
    }
  }
  if (
    [...data.classes, ...data.exams, ...data.studyTopics].some((r) => !subjectIds.has(r.subjectId))
  ) {
    return "há aulas, provas ou temas ligados a uma disciplina que não está no arquivo";
  }
  if (data.studyTopics.some((t) => t.examId && !examIds.has(t.examId))) {
    return "há temas ligados a uma prova que não está no arquivo";
  }
  if (data.reviews.some((r) => !topicIds.has(r.topicId))) {
    return "há revisões ligadas a um tema que não está no arquivo";
  }
  return null;
}

/**
 * Validates a MedFlow backup file (as produced by `exportBackupJson`).
 * Errors are pt-BR messages ready for the UI.
 */
export function parseBackupJson(raw: string): BackupParseResult {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, error: "O arquivo não é um JSON válido." };
  }

  const version = (json as { version?: unknown } | null)?.version;
  if (typeof version === "number" && version > 1) {
    return {
      ok: false,
      error:
        "Este backup foi feito por uma versão mais nova do MedFlow. Atualize o app e tente de novo.",
    };
  }

  const parsed = backupFileSchema.safeParse(json);
  if (!parsed.success) {
    return { ok: false, error: "Este arquivo não parece ser um backup do MedFlow." };
  }

  const snapshot: LocalSnapshot = parsed.data.data;
  const broken = findBrokenReference(snapshot);
  if (broken) {
    return { ok: false, error: `Backup inconsistente: ${broken}.` };
  }

  return { ok: true, backup: { exportedAt: parsed.data.exportedAt, snapshot } };
}

/** Short pt-BR summary of what a backup holds, e.g. "2 períodos · 40 aulas · 12 temas". */
export function summarizeBackup(snapshot: LocalSnapshot): string {
  const parts: Array<[number, string, string]> = [
    [snapshot.semesters.length, "período", "períodos"],
    [snapshot.classes.length, "aula", "aulas"],
    [snapshot.exams.length, "prova", "provas"],
    [snapshot.studyTopics.length, "tema", "temas"],
    [snapshot.fieldNotes.length, "anotação", "anotações"],
  ];
  const text = parts
    .filter(([count]) => count > 0)
    .map(([count, one, many]) => `${count} ${count === 1 ? one : many}`)
    .join(" · ");
  return text || "nenhum dado";
}
