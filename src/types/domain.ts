import { z } from "zod";

export type WeekParity = "week_a" | "week_b";
export type ClassFrequency = "weekly" | "week_a" | "week_b";
export type ClassType = "theory" | "practice";
export type DayOfWeek = 1 | 2 | 3 | 4 | 5;
export type ColorToken = "theory" | "practice";
export type AttendanceStatus = "present" | "absent";
export type FreeBlockCategory = "study" | "review" | "workout" | "personal" | "custom";
export type StudyFormat = "theory" | "questions" | "summary" | "flashcards";
export type FreeBlockRecurrence = "once" | "week_a" | "week_b" | "weekly";

export interface Semester {
  id: string;
  name: string;
  shortName: string;
  code: string;
  subgroup: string;
  weekAStartDate: string; // YYYY-MM-DD
  isActive: boolean;
  isArchived: boolean;
  createdAt: string;
}

export interface PracticeLocation {
  id: string;
  name: string;
  address: string;
  mapsUrl: string;
  defaultChecklist: string[];
}

export interface Subject {
  id: string;
  semesterId: string;
  name: string;
  professor: string;
  colorToken: ColorToken;
  targetTopicsCount: number;
  maxAbsences?: number;
}

export interface ClassSession {
  id: string;
  semesterId: string;
  subjectId: string;
  locationId: string | null;
  dayOfWeek: DayOfWeek;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  classType: ClassType;
  groupLabel: string;
  frequency: ClassFrequency;
  roomOrObs: string;
  professorOverride?: string;
}

export interface ChecklistState {
  id: string; // `${classId}:${dateKey}`
  classId: string;
  dateKey: string; // YYYY-MM-DD
  checkedItems: string[];
}

export interface ClassAttendance {
  id: string; // `${classId}:${dateKey}`
  semesterId: string;
  subjectId: string;
  classId: string;
  dateKey: string; // YYYY-MM-DD
  status: AttendanceStatus;
  updatedAt: string; // ISO string
}

export interface Exam {
  id: string;
  semesterId: string;
  subjectId: string;
  title: string;
  examDate: string; // YYYY-MM-DD
  examTime: string; // HH:mm
  room: string;
}

export interface StudyTopic {
  id: string;
  semesterId: string;
  subjectId: string;
  examId?: string | null;
  title: string;
  studiedAt: string; // YYYY-MM-DD
}

export interface SpacedReview {
  id: string;
  semesterId: string;
  topicId: string;
  intervalDays: 1 | 7 | 15;
  dueDate: string; // YYYY-MM-DD
  completedAt: string | null; // ISO string or null
}

export interface FieldNote {
  id: string;
  semesterId: string;
  subjectId: string | null;
  locationId: string | null;
  title: string;
  content: string;
  tags: string[];
  researchLater: boolean;
  createdAt: string; // ISO string
  /** Day of the practice the note is about (YYYY-MM-DD); null/absent → use createdAt. */
  practiceDate?: string | null;
  /** Quick capture not yet completed ("Para completar"); absent → false. */
  needsReview?: boolean;
}

export interface FreeWindowBlock {
  id: string;
  semesterId: string;
  dayOfWeek: DayOfWeek;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  category: FreeBlockCategory;
  title: string;
  recurrence: FreeBlockRecurrence;
  dateKey: string | null; // YYYY-MM-DD when recurrence === "once"
  subjectId: string | null;
  studyFormat: StudyFormat | null;
  examId: string | null;
  reviewId: string | null;
  subtypeLabel: string;
  notes: string;
  completedDates: string[];
  loggedMinutes: number;
  focusLogs?: Record<string, number>;
  createdAt: string; // ISO string
}

export interface FreeWindowContext {
  dayOfWeek: DayOfWeek;
  dateKey: string;
  weekParity: WeekParity;
  startTime: string;
  endTime: string;
  shiftLabel: string;
  initialMode?: "plan" | "focus";
  initialBlockId?: string;
}

export interface DetectedClassDraft {
  tempId: string;
  selected: boolean;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  subjectName: string;
  classType: ClassType;
  groupLabel: string;
  locationName: string;
  frequency: ClassFrequency;
  professor: string;
  roomOrObs: string;
}

export type AppTab = "hoje" | "grade" | "estudos" | "pratica";
export type AppOverlayView = "none" | "settings" | "import";

export const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
export const dateKeyPattern = /^\d{4}-\d{2}-\d{2}$/;

export const semesterInputSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do período."),
  shortName: z.string().trim().min(2, "Informe o nome curto."),
  code: z.string().trim().min(1, "Informe a sigla (ex.: P6).").max(8),
  subgroup: z.string().trim().default("Subgrupo 3"),
  weekAStartDate: z.string().regex(dateKeyPattern, "Data-base inválida."),
});

export const practiceLocationInputSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do local."),
  address: z.string().trim().default(""),
  mapsUrl: z
    .string()
    .trim()
    .refine(
      (val) => val.length === 0 || /^https?:\/\//i.test(val),
      "Informe uma URL válida começando com https:// ou http://.",
    )
    .default(""),
  defaultChecklist: z.array(z.string().trim().min(1)).default([]),
});

export const subjectInputSchema = z.object({
  semesterId: z.string().min(1),
  name: z.string().trim().min(2, "Informe o nome da disciplina."),
  professor: z.string().trim().default(""),
  colorToken: z.enum(["theory", "practice"]).default("theory"),
  targetTopicsCount: z.number().int().min(1).max(200).default(10),
  maxAbsences: z.number().int().min(1).max(60).default(6),
});

export const attendanceInputSchema = z.object({
  semesterId: z.string().min(1),
  subjectId: z.string().min(1),
  classId: z.string().min(1),
  dateKey: z.string().regex(dateKeyPattern, "Data inválida."),
  status: z.enum(["present", "absent"]),
});

export const classInputSchema = z
  .object({
    semesterId: z.string().min(1),
    subjectId: z.string().min(1, "Selecione uma disciplina."),
    locationId: z.string().nullable(),
    dayOfWeek: z.union([
      z.literal(1),
      z.literal(2),
      z.literal(3),
      z.literal(4),
      z.literal(5),
    ]),
    startTime: z.string().regex(timePattern, "Horário inicial inválido."),
    endTime: z.string().regex(timePattern, "Horário final inválido."),
    classType: z.enum(["theory", "practice"]),
    groupLabel: z.string().trim().min(1, "Informe o grupo."),
    frequency: z.enum(["weekly", "week_a", "week_b"]),
    roomOrObs: z.string().trim().default(""),
    professorOverride: z.string().trim().optional(),
  })
  .refine((data) => data.endTime > data.startTime, {
    message: "O horário final deve ser maior que o inicial.",
    path: ["endTime"],
  });

export const examInputSchema = z.object({
  semesterId: z.string().min(1),
  subjectId: z.string().min(1, "Selecione a disciplina."),
  title: z.string().trim().min(2, "Informe o título da prova."),
  examDate: z.string().regex(dateKeyPattern, "Data inválida."),
  examTime: z.string().regex(timePattern, "Horário inválido.").default("08:00"),
  room: z.string().trim().default("Sala a definir"),
});

export const studyTopicInputSchema = z.object({
  semesterId: z.string().min(1),
  subjectId: z.string().min(1, "Selecione a disciplina."),
  examId: z.string().min(1).nullable().optional(),
  title: z.string().trim().min(2, "Informe o tema estudado."),
  studiedAt: z.string().regex(dateKeyPattern, "Data inválida."),
});

export const fieldNoteInputSchema = z.object({
  semesterId: z.string().trim().default(""),
  subjectId: z.string().nullable(),
  locationId: z.string().nullable(),
  title: z.string().trim().min(2, "Informe o título da anotação."),
  content: z.string().trim().default(""),
  tags: z.array(z.string().trim().min(1)).default([]),
  researchLater: z.boolean().default(false),
  practiceDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  needsReview: z
    .boolean()
    .optional()
    .transform((v) => v ?? false),
});

export const freeWindowBlockInputSchema = z
  .object({
    semesterId: z.string().min(1),
    dayOfWeek: z.union([
      z.literal(1),
      z.literal(2),
      z.literal(3),
      z.literal(4),
      z.literal(5),
    ]),
    startTime: z.string().regex(timePattern, "Horário inicial inválido."),
    endTime: z.string().regex(timePattern, "Horário final inválido."),
    category: z.enum(["study", "review", "workout", "personal", "custom"]),
    title: z.string().trim().min(2, "Informe o título da atividade."),
    recurrence: z.enum(["once", "week_a", "week_b", "weekly"]).default("once"),
    dateKey: z.string().regex(dateKeyPattern, "Data inválida.").nullable().default(null),
    subjectId: z.string().nullable().default(null),
    studyFormat: z
      .enum(["theory", "questions", "summary", "flashcards"])
      .nullable()
      .default(null),
    examId: z.string().nullable().default(null),
    reviewId: z.string().nullable().default(null),
    subtypeLabel: z.string().trim().default(""),
    notes: z.string().trim().default(""),
    completedDates: z.array(z.string().regex(dateKeyPattern)).default([]),
    loggedMinutes: z.number().int().min(0).default(0),
    focusLogs: z.record(z.string().regex(dateKeyPattern), z.number().int().min(0)).default({}),
  })
  .refine((data) => data.endTime > data.startTime, {
    message: "O horário final deve ser maior que o inicial.",
    path: ["endTime"],
  })
  .refine((data) => data.recurrence !== "once" || Boolean(data.dateKey), {
    message: "Informe a data para atividade pontual.",
    path: ["dateKey"],
  });

export const detectedClassDraftSchema = z
  .object({
    tempId: z.string().min(1),
    selected: z.boolean(),
    dayOfWeek: z.union([
      z.literal(1),
      z.literal(2),
      z.literal(3),
      z.literal(4),
      z.literal(5),
    ]),
    startTime: z.string().regex(timePattern, "Horário inicial inválido."),
    endTime: z.string().regex(timePattern, "Horário final inválido."),
    subjectName: z.string().trim().min(1, "Informe o nome da disciplina."),
    classType: z.enum(["theory", "practice"]),
    groupLabel: z.string().trim().min(1, "Informe o grupo."),
    locationName: z.string().trim().default(""),
    frequency: z.enum(["weekly", "week_a", "week_b"]),
    professor: z.string().trim().default(""),
    roomOrObs: z.string().trim().default(""),
  })
  .refine((data) => data.endTime > data.startTime, {
    message: "O horário final deve ser maior que o inicial.",
    path: ["endTime"],
  });
