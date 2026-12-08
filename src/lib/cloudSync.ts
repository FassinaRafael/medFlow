import { db, type MedFlowDatabase } from "../db/medflowDb";
import type {
  AttendanceStatus,
  ChecklistState,
  ClassAttendance,
  ClassSession,
  Exam,
  FieldNote,
  FreeBlockCategory,
  FreeBlockRecurrence,
  FreeWindowBlock,
  PracticeLocation,
  Semester,
  SpacedReview,
  StudyFormat,
  StudyTopic,
  Subject,
} from "../types/domain";
import { supabase } from "./supabaseClient";

export type CloudSyncStatus = "idle" | "syncing" | "synced" | "error";

export interface CloudSyncState {
  status: CloudSyncStatus;
  errorMessage: string | null;
  lastSyncedAt: string | null;
}

export interface LocalSnapshot {
  semesters: Semester[];
  practiceLocations: PracticeLocation[];
  subjects: Subject[];
  classes: ClassSession[];
  checklistStates: ChecklistState[];
  classAttendance?: ClassAttendance[];
  exams: Exam[];
  studyTopics: StudyTopic[];
  reviews: SpacedReview[];
  fieldNotes: FieldNote[];
  freeWindowBlocks: FreeWindowBlock[];
}

export const EMPTY_SNAPSHOT: LocalSnapshot = {
  semesters: [],
  practiceLocations: [],
  subjects: [],
  classes: [],
  checklistStates: [],
  classAttendance: [],
  exams: [],
  studyTopics: [],
  reviews: [],
  fieldNotes: [],
  freeWindowBlocks: [],
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // RFC 4122 v4 fallback for environments without crypto.randomUUID
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function normalizeUuid(value: string, idMap: Map<string, string>): string {
  if (isUuid(value)) return value;
  const existing = idMap.get(value);
  if (existing) return existing;
  const created = generateUuid();
  idMap.set(value, created);
  return created;
}

function normalizeNullableUuid(
  value: string | null,
  idMap: Map<string, string>,
): string | null {
  if (!value) return null;
  return normalizeUuid(value, idMap);
}

export function remapLegacyIdsToUuids(snapshot: LocalSnapshot): LocalSnapshot {
  const idMap = new Map<string, string>();

  for (const s of snapshot.semesters) normalizeUuid(s.id, idMap);
  for (const l of snapshot.practiceLocations) normalizeUuid(l.id, idMap);
  for (const sub of snapshot.subjects) normalizeUuid(sub.id, idMap);
  for (const c of snapshot.classes) normalizeUuid(c.id, idMap);
  for (const e of snapshot.exams) normalizeUuid(e.id, idMap);
  for (const t of snapshot.studyTopics) normalizeUuid(t.id, idMap);
  for (const r of snapshot.reviews) normalizeUuid(r.id, idMap);
  for (const n of snapshot.fieldNotes) normalizeUuid(n.id, idMap);
  for (const b of snapshot.freeWindowBlocks ?? []) normalizeUuid(b.id, idMap);
  for (const a of snapshot.classAttendance ?? []) {
    normalizeUuid(a.semesterId, idMap);
    normalizeUuid(a.subjectId, idMap);
    normalizeUuid(a.classId, idMap);
  }

  const semesters: Semester[] = snapshot.semesters.map((s) => ({
    ...s,
    id: normalizeUuid(s.id, idMap),
  }));

  const practiceLocations: PracticeLocation[] = snapshot.practiceLocations.map((l) => ({
    ...l,
    id: normalizeUuid(l.id, idMap),
  }));

  const subjects: Subject[] = snapshot.subjects.map((sub) => ({
    ...sub,
    id: normalizeUuid(sub.id, idMap),
    semesterId: normalizeUuid(sub.semesterId, idMap),
  }));

  const classes: ClassSession[] = snapshot.classes.map((c) => ({
    ...c,
    id: normalizeUuid(c.id, idMap),
    semesterId: normalizeUuid(c.semesterId, idMap),
    subjectId: normalizeUuid(c.subjectId, idMap),
    locationId: normalizeNullableUuid(c.locationId, idMap),
  }));

  const checklistStates: ChecklistState[] = snapshot.checklistStates.map((cs) => {
    const classId = normalizeUuid(cs.classId, idMap);
    return {
      ...cs,
      id: `${classId}:${cs.dateKey}`,
      classId,
    };
  });

  const classAttendance: ClassAttendance[] = (snapshot.classAttendance ?? []).map((att) => {
    const classId = normalizeUuid(att.classId, idMap);
    return {
      ...att,
      id: `${classId}:${att.dateKey}`,
      semesterId: normalizeUuid(att.semesterId, idMap),
      subjectId: normalizeUuid(att.subjectId, idMap),
      classId,
    };
  });

  const exams: Exam[] = snapshot.exams.map((e) => ({
    ...e,
    id: normalizeUuid(e.id, idMap),
    semesterId: normalizeUuid(e.semesterId, idMap),
    subjectId: normalizeUuid(e.subjectId, idMap),
  }));

  const studyTopics: StudyTopic[] = snapshot.studyTopics.map((t) => ({
    ...t,
    id: normalizeUuid(t.id, idMap),
    semesterId: normalizeUuid(t.semesterId, idMap),
    subjectId: normalizeUuid(t.subjectId, idMap),
  }));

  const reviews: SpacedReview[] = snapshot.reviews.map((r) => ({
    ...r,
    id: normalizeUuid(r.id, idMap),
    semesterId: normalizeUuid(r.semesterId, idMap),
    topicId: normalizeUuid(r.topicId, idMap),
  }));

  const fieldNotes: FieldNote[] = snapshot.fieldNotes.map((n) => ({
    ...n,
    id: normalizeUuid(n.id, idMap),
    semesterId: normalizeNullableUuid(n.semesterId || null, idMap) ?? "",
    subjectId: normalizeNullableUuid(n.subjectId, idMap),
    locationId: normalizeNullableUuid(n.locationId, idMap),
  }));

  const freeWindowBlocks: FreeWindowBlock[] = (snapshot.freeWindowBlocks ?? []).map((b) => ({
    ...b,
    id: normalizeUuid(b.id, idMap),
    semesterId: normalizeUuid(b.semesterId, idMap),
    subjectId: normalizeNullableUuid(b.subjectId, idMap),
    examId: normalizeNullableUuid(b.examId, idMap),
    reviewId: normalizeNullableUuid(b.reviewId, idMap),
  }));

  return {
    semesters,
    practiceLocations,
    subjects,
    classes,
    checklistStates,
    classAttendance,
    exams,
    studyTopics,
    reviews,
    fieldNotes,
    freeWindowBlocks,
  };
}

export type SyncOutboxOperation =
  | { type: "upsert_semesters"; semesters: Semester[] }
  | { type: "upsert_location"; location: PracticeLocation }
  | { type: "upsert_subject"; subject: Subject }
  | { type: "upsert_class"; classSession: ClassSession }
  | { type: "upsert_checklist"; checklist: ChecklistState }
  | { type: "upsert_attendance"; attendance: ClassAttendance }
  | { type: "delete_attendance"; classId: string; dateKey: string }
  | { type: "upsert_exam"; exam: Exam }
  | { type: "upsert_topic_and_reviews"; topic: StudyTopic; reviews: SpacedReview[] }
  | { type: "upsert_review"; review: SpacedReview }
  | { type: "upsert_field_note"; note: FieldNote }
  | { type: "upsert_free_window_block"; block: FreeWindowBlock }
  | {
      type: "delete_by_id";
      table:
        | "practice_locations"
        | "subjects"
        | "classes"
        | "exams"
        | "study_topics"
        | "field_notes"
        | "free_window_blocks";
      id: string;
    }
  | { type: "push_snapshot"; snapshot: LocalSnapshot }
  | { type: "clear_all" }
  | { type: "reset_to_seed" };

export interface SyncOutboxEntry {
  id: string;
  userId: string;
  createdAt: string;
  operation: SyncOutboxOperation;
}

const SYNC_OUTBOX_STORAGE_KEY = "medflow_sync_outbox_v1";

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function readSyncOutbox(storage: Storage | null = getSafeLocalStorage()): SyncOutboxEntry[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(SYNC_OUTBOX_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SyncOutboxEntry[]) : [];
  } catch {
    return [];
  }
}

function writeSyncOutbox(
  entries: SyncOutboxEntry[],
  storage: Storage | null = getSafeLocalStorage(),
): void {
  if (!storage) return;
  try {
    if (entries.length === 0) {
      storage.removeItem(SYNC_OUTBOX_STORAGE_KEY);
    } else {
      storage.setItem(SYNC_OUTBOX_STORAGE_KEY, JSON.stringify(entries));
    }
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function clearSyncOutbox(storage: Storage | null = getSafeLocalStorage()): void {
  writeSyncOutbox([], storage);
}

export function enqueueSyncOutbox(
  userId: string,
  operation: SyncOutboxOperation,
  storage: Storage | null = getSafeLocalStorage(),
): SyncOutboxEntry[] {
  const entry: SyncOutboxEntry = {
    id: generateUuid(),
    userId,
    createdAt: new Date().toISOString(),
    operation,
  };

  const current = readSyncOutbox(storage);
  // A full clear or reset supersedes earlier mutations for the same user
  const next =
    operation.type === "clear_all" || operation.type === "reset_to_seed"
      ? [...current.filter((item) => item.userId !== userId), entry]
      : [...current, entry];

  writeSyncOutbox(next, storage);
  return next;
}

function removeSyncOutboxEntry(
  entryId: string,
  storage: Storage | null = getSafeLocalStorage(),
): void {
  const current = readSyncOutbox(storage);
  writeSyncOutbox(
    current.filter((item) => item.id !== entryId),
    storage,
  );
}

// Serialized promise queue to prevent race conditions between mutations and pulls
let syncQueueTail: Promise<unknown> = Promise.resolve();

export function enqueueSerializedSync<T>(task: () => Promise<T>): Promise<T> {
  const run = syncQueueTail.then(task, task);
  syncQueueTail = run.catch(() => undefined);
  return run;
}

// --- Sync Status Subscription ---
type SyncListener = (state: CloudSyncState) => void;
const listeners = new Set<SyncListener>();
let currentSyncState: CloudSyncState = {
  status: "idle",
  errorMessage: null,
  lastSyncedAt: null,
};

function updateSyncState(partial: Partial<CloudSyncState>): void {
  currentSyncState = { ...currentSyncState, ...partial };
  for (const listener of listeners) {
    listener(currentSyncState);
  }
}

export function subscribeCloudSyncState(listener: SyncListener): () => void {
  listeners.add(listener);
  listener(currentSyncState);
  return () => {
    listeners.delete(listener);
  };
}

export function resetCloudSyncState(): void {
  clearSyncOutbox();
  updateSyncState({ status: "idle", errorMessage: null, lastSyncedAt: null });
}

// --- Local Snapshot Helpers ---
export async function readLocalSnapshot(
  database: MedFlowDatabase = db,
): Promise<LocalSnapshot> {
  const [
    semesters,
    practiceLocations,
    subjects,
    classes,
    checklistStates,
    classAttendance,
    exams,
    studyTopics,
    reviews,
    fieldNotes,
    freeWindowBlocks,
  ] = await Promise.all([
    database.semesters.toArray(),
    database.practiceLocations.toArray(),
    database.subjects.toArray(),
    database.classes.toArray(),
    database.checklistStates.toArray(),
    database.classAttendance.toArray(),
    database.exams.toArray(),
    database.studyTopics.toArray(),
    database.reviews.toArray(),
    database.fieldNotes.toArray(),
    database.freeWindowBlocks.toArray(),
  ]);

  return {
    semesters,
    practiceLocations,
    subjects,
    classes,
    checklistStates,
    classAttendance,
    exams,
    studyTopics,
    reviews,
    fieldNotes,
    freeWindowBlocks,
  };
}

export async function replaceLocalSnapshot(
  snapshot: LocalSnapshot,
  database: MedFlowDatabase = db,
): Promise<void> {
  const blocks = snapshot.freeWindowBlocks ?? [];
  const attendance = snapshot.classAttendance ?? [];
  await database.transaction(
    "rw",
    [
      database.semesters,
      database.practiceLocations,
      database.subjects,
      database.classes,
      database.checklistStates,
      database.classAttendance,
      database.exams,
      database.studyTopics,
      database.reviews,
      database.fieldNotes,
      database.freeWindowBlocks,
    ],
    async () => {
      await database.semesters.clear();
      await database.practiceLocations.clear();
      await database.subjects.clear();
      await database.classes.clear();
      await database.checklistStates.clear();
      await database.classAttendance.clear();
      await database.exams.clear();
      await database.studyTopics.clear();
      await database.reviews.clear();
      await database.fieldNotes.clear();
      await database.freeWindowBlocks.clear();

      if (snapshot.semesters.length > 0) await database.semesters.bulkAdd(snapshot.semesters);
      if (snapshot.practiceLocations.length > 0) {
        await database.practiceLocations.bulkAdd(snapshot.practiceLocations);
      }
      if (snapshot.subjects.length > 0) await database.subjects.bulkAdd(snapshot.subjects);
      if (snapshot.classes.length > 0) await database.classes.bulkAdd(snapshot.classes);
      if (snapshot.checklistStates.length > 0) {
        await database.checklistStates.bulkAdd(snapshot.checklistStates);
      }
      if (attendance.length > 0) {
        await database.classAttendance.bulkAdd(attendance);
      }
      if (snapshot.exams.length > 0) await database.exams.bulkAdd(snapshot.exams);
      if (snapshot.studyTopics.length > 0) await database.studyTopics.bulkAdd(snapshot.studyTopics);
      if (snapshot.reviews.length > 0) await database.reviews.bulkAdd(snapshot.reviews);
      if (snapshot.fieldNotes.length > 0) await database.fieldNotes.bulkAdd(snapshot.fieldNotes);
      if (blocks.length > 0) await database.freeWindowBlocks.bulkAdd(blocks);
    },
  );
}

// --- Supabase Row Mappers ---
function toSemesterRow(s: Semester, userId: string) {
  return {
    id: s.id,
    user_id: userId,
    name: s.name,
    short_name: s.shortName,
    code: s.code,
    subgroup: s.subgroup,
    week_a_start_date: s.weekAStartDate,
    is_active: s.isActive,
    is_archived: s.isArchived,
    created_at: s.createdAt,
  };
}

function toLocationRow(l: PracticeLocation, userId: string) {
  return {
    id: l.id,
    user_id: userId,
    name: l.name,
    address: l.address,
    maps_url: l.mapsUrl,
    default_checklist: l.defaultChecklist,
  };
}

function toSubjectRow(s: Subject, userId: string) {
  return {
    id: s.id,
    user_id: userId,
    semester_id: s.semesterId,
    name: s.name,
    professor: s.professor,
    color_token: s.colorToken,
    target_topics_count: s.targetTopicsCount,
    max_absences: s.maxAbsences ?? 6,
  };
}

function toClassRow(c: ClassSession, userId: string) {
  return {
    id: c.id,
    user_id: userId,
    semester_id: c.semesterId,
    subject_id: c.subjectId,
    location_id: c.locationId,
    day_of_week: c.dayOfWeek,
    start_time: c.startTime,
    end_time: c.endTime,
    class_type: c.classType,
    group_label: c.groupLabel,
    frequency: c.frequency,
    room_or_obs: c.roomOrObs,
    professor_override: c.professorOverride ?? null,
  };
}

function toChecklistRow(cs: ChecklistState, userId: string) {
  return {
    user_id: userId,
    class_id: cs.classId,
    date_key: cs.dateKey,
    checked_items: cs.checkedItems,
  };
}

function toAttendanceRow(a: ClassAttendance, userId: string) {
  return {
    user_id: userId,
    semester_id: a.semesterId,
    subject_id: a.subjectId,
    class_id: a.classId,
    date_key: a.dateKey,
    status: a.status,
    updated_at: a.updatedAt,
  };
}

function toExamRow(e: Exam, userId: string) {
  return {
    id: e.id,
    user_id: userId,
    semester_id: e.semesterId,
    subject_id: e.subjectId,
    title: e.title,
    exam_date: e.examDate,
    exam_time: e.examTime,
    room: e.room,
  };
}

function toTopicRow(t: StudyTopic, userId: string) {
  return {
    id: t.id,
    user_id: userId,
    semester_id: t.semesterId,
    subject_id: t.subjectId,
    title: t.title,
    studied_at: t.studiedAt,
  };
}

function toReviewRow(r: SpacedReview, userId: string) {
  return {
    id: r.id,
    user_id: userId,
    semester_id: r.semesterId,
    topic_id: r.topicId,
    interval_days: r.intervalDays,
    due_date: r.dueDate,
    completed_at: r.completedAt,
  };
}

function toFieldNoteRow(n: FieldNote, userId: string) {
  return {
    id: n.id,
    user_id: userId,
    semester_id: n.semesterId.trim() ? n.semesterId.trim() : null,
    subject_id: n.subjectId,
    location_id: n.locationId,
    title: n.title,
    content: n.content,
    tags: n.tags,
    research_later: n.researchLater,
    created_at: n.createdAt,
  };
}

function toFreeWindowBlockRow(b: FreeWindowBlock, userId: string) {
  return {
    id: b.id,
    user_id: userId,
    semester_id: b.semesterId,
    day_of_week: b.dayOfWeek,
    start_time: b.startTime,
    end_time: b.endTime,
    category: b.category,
    title: b.title,
    recurrence: b.recurrence,
    date_key: b.dateKey,
    subject_id: b.subjectId,
    study_format: b.studyFormat,
    exam_id: b.examId,
    review_id: b.reviewId,
    subtype_label: b.subtypeLabel,
    notes: b.notes,
    completed_dates: b.completedDates,
    logged_minutes: b.loggedMinutes,
    focus_logs: b.focusLogs ?? {},
    created_at: b.createdAt,
  };
}

function assertNoError(error: { message: string } | null): void {
  if (error) {
    throw new Error(error.message);
  }
}

export async function pushSnapshotToCloud(
  userId: string,
  snapshot: LocalSnapshot,
): Promise<void> {
  if (!supabase) return;

  if (snapshot.semesters.length > 0) {
    const { error } = await supabase
      .from("semesters")
      .upsert(snapshot.semesters.map((s) => toSemesterRow(s, userId)), { onConflict: "id" });
    assertNoError(error);
  }

  if (snapshot.practiceLocations.length > 0) {
    const { error } = await supabase
      .from("practice_locations")
      .upsert(snapshot.practiceLocations.map((l) => toLocationRow(l, userId)), {
        onConflict: "id",
      });
    assertNoError(error);
  }

  if (snapshot.subjects.length > 0) {
    const { error } = await supabase
      .from("subjects")
      .upsert(snapshot.subjects.map((s) => toSubjectRow(s, userId)), { onConflict: "id" });
    assertNoError(error);
  }

  if (snapshot.classes.length > 0) {
    const { error } = await supabase
      .from("classes")
      .upsert(snapshot.classes.map((c) => toClassRow(c, userId)), { onConflict: "id" });
    assertNoError(error);
  }

  if (snapshot.checklistStates.length > 0) {
    const { error } = await supabase
      .from("class_checklist_states")
      .upsert(snapshot.checklistStates.map((cs) => toChecklistRow(cs, userId)), {
        onConflict: "user_id,class_id,date_key",
      });
    assertNoError(error);
  }

  const attendanceRows = snapshot.classAttendance ?? [];
  if (attendanceRows.length > 0) {
    const { error } = await supabase
      .from("class_attendance")
      .upsert(attendanceRows.map((a) => toAttendanceRow(a, userId)), {
        onConflict: "user_id,class_id,date_key",
      });
    assertNoError(error);
  }

  if (snapshot.exams.length > 0) {
    const { error } = await supabase
      .from("exams")
      .upsert(snapshot.exams.map((e) => toExamRow(e, userId)), { onConflict: "id" });
    assertNoError(error);
  }

  if (snapshot.studyTopics.length > 0) {
    const { error } = await supabase
      .from("study_topics")
      .upsert(snapshot.studyTopics.map((t) => toTopicRow(t, userId)), { onConflict: "id" });
    assertNoError(error);
  }

  if (snapshot.reviews.length > 0) {
    const { error } = await supabase
      .from("reviews")
      .upsert(snapshot.reviews.map((r) => toReviewRow(r, userId)), { onConflict: "id" });
    assertNoError(error);
  }

  if (snapshot.fieldNotes.length > 0) {
    const { error } = await supabase
      .from("field_notes")
      .upsert(snapshot.fieldNotes.map((n) => toFieldNoteRow(n, userId)), { onConflict: "id" });
    assertNoError(error);
  }

  const freeBlocks = snapshot.freeWindowBlocks ?? [];
  if (freeBlocks.length > 0) {
    const { error } = await supabase
      .from("free_window_blocks")
      .upsert(freeBlocks.map((b) => toFreeWindowBlockRow(b, userId)), { onConflict: "id" });
    assertNoError(error);
  }
}

export async function executeOutboxOperation(
  userId: string,
  operation: SyncOutboxOperation,
  database: MedFlowDatabase = db,
): Promise<void> {
  switch (operation.type) {
    case "upsert_semesters":
      await cloudMutations.upsertSemesters(operation.semesters, userId);
      return;
    case "upsert_location":
      await cloudMutations.upsertLocation(operation.location, userId);
      return;
    case "upsert_subject":
      await cloudMutations.upsertSubject(operation.subject, userId);
      return;
    case "upsert_class":
      await cloudMutations.upsertClass(operation.classSession, userId);
      return;
    case "upsert_checklist":
      await cloudMutations.upsertChecklist(operation.checklist, userId);
      return;
    case "upsert_attendance":
      await cloudMutations.upsertAttendance(operation.attendance, userId);
      return;
    case "delete_attendance":
      await cloudMutations.deleteAttendance(operation.classId, operation.dateKey, userId);
      return;
    case "upsert_exam":
      await cloudMutations.upsertExam(operation.exam, userId);
      return;
    case "upsert_topic_and_reviews":
      await cloudMutations.upsertTopicAndReviews(operation.topic, operation.reviews, userId);
      return;
    case "upsert_review":
      await cloudMutations.upsertReview(operation.review, userId);
      return;
    case "upsert_field_note":
      await cloudMutations.upsertFieldNote(operation.note, userId);
      return;
    case "upsert_free_window_block":
      await cloudMutations.upsertFreeWindowBlock(operation.block, userId);
      return;
    case "delete_by_id":
      await cloudMutations.deleteById(operation.table, operation.id, userId);
      return;
    case "push_snapshot":
      await pushSnapshotToCloud(userId, operation.snapshot);
      return;
    case "clear_all":
      await deleteAllCloudRowsForUser(userId);
      return;
    case "reset_to_seed": {
      await deleteAllCloudRowsForUser(userId);
      const local = await readLocalSnapshot(database);
      const remapped = remapLegacyIdsToUuids(local);
      await replaceLocalSnapshot(remapped, database);
      await pushSnapshotToCloud(userId, remapped);
      return;
    }
  }
}

export async function flushPendingOutbox(
  userId: string,
  options: {
    database?: MedFlowDatabase;
    storage?: Storage | null;
    executor?: (userId: string, operation: SyncOutboxOperation) => Promise<void>;
  } = {},
): Promise<number> {
  const database = options.database ?? db;
  const storage = options.storage !== undefined ? options.storage : getSafeLocalStorage();
  const executor =
    options.executor ??
    ((uid: string, op: SyncOutboxOperation) => executeOutboxOperation(uid, op, database));

  const pending = readSyncOutbox(storage).filter((entry) => entry.userId === userId);
  if (pending.length === 0) return 0;

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new Error("Sem conexão para enviar alterações pendentes.");
  }

  let flushedCount = 0;
  for (const entry of pending) {
    await executor(userId, entry.operation);
    removeSyncOutboxEntry(entry.id, storage);
    flushedCount += 1;
  }
  return flushedCount;
}

export async function pullCloudToLocal(
  userId: string,
  database: MedFlowDatabase = db,
  options: {
    storage?: Storage | null;
    outboxExecutor?: (userId: string, operation: SyncOutboxOperation) => Promise<void>;
    fetchRemoteSnapshot?: (userId: string) => Promise<LocalSnapshot>;
  } = {},
): Promise<LocalSnapshot> {
  const isCustomRunner = Boolean(options.fetchRemoteSnapshot);
  if (!supabase && !isCustomRunner) {
    return readLocalSnapshot(database);
  }

  return enqueueSerializedSync(async () => {
    const storage = options.storage !== undefined ? options.storage : getSafeLocalStorage();
    updateSyncState({ status: "syncing", errorMessage: null });

    try {
      // Flush offline/in-flight local mutations BEFORE pulling so remote never overwrites them
      await flushPendingOutbox(userId, {
        database,
        storage,
        executor: options.outboxExecutor,
      });

      const snapshot = options.fetchRemoteSnapshot
        ? await options.fetchRemoteSnapshot(userId)
        : await fetchRemoteSnapshotFromSupabase(userId);

      // Abort replaceLocalSnapshot if new mutations arrived in the outbox while pulling
      const remainingPending = readSyncOutbox(storage).filter((e) => e.userId === userId);
      if (remainingPending.length > 0) {
        await flushPendingOutbox(userId, {
          database,
          storage,
          executor: options.outboxExecutor,
        });
        throw new Error(
          "Novas alterações locais foram detectadas durante a sincronização. Tente novamente.",
        );
      }

      await replaceLocalSnapshot(snapshot, database);
      updateSyncState({
        status: "synced",
        errorMessage: null,
        lastSyncedAt: new Date().toISOString(),
      });
      return snapshot;
    } catch (err) {
      updateSyncState({
        status: "error",
        errorMessage: err instanceof Error ? err.message : "Erro ao sincronizar com a nuvem.",
      });
      throw err;
    }
  });
}

async function fetchRemoteSnapshotFromSupabase(userId: string): Promise<LocalSnapshot> {
  if (!supabase) return EMPTY_SNAPSHOT;

  const [semRes, locRes, subRes, clsRes, chkRes, attRes, exmRes, topRes, revRes, noteRes, freeRes] =
    await Promise.all([
      supabase.from("semesters").select("*").eq("user_id", userId),
      supabase.from("practice_locations").select("*").eq("user_id", userId),
      supabase.from("subjects").select("*").eq("user_id", userId),
      supabase.from("classes").select("*").eq("user_id", userId),
      supabase.from("class_checklist_states").select("*").eq("user_id", userId),
      supabase.from("class_attendance").select("*").eq("user_id", userId),
      supabase.from("exams").select("*").eq("user_id", userId),
      supabase.from("study_topics").select("*").eq("user_id", userId),
      supabase.from("reviews").select("*").eq("user_id", userId),
      supabase.from("field_notes").select("*").eq("user_id", userId),
      supabase.from("free_window_blocks").select("*").eq("user_id", userId),
    ]);

  assertNoError(semRes.error);
  assertNoError(locRes.error);
  assertNoError(subRes.error);
  assertNoError(clsRes.error);
  assertNoError(chkRes.error);
  assertNoError(attRes.error);
  assertNoError(exmRes.error);
  assertNoError(topRes.error);
  assertNoError(revRes.error);
  assertNoError(noteRes.error);
  assertNoError(freeRes.error);

  return {
    semesters: (semRes.data ?? []).map((r) => ({
      id: String(r.id),
      name: String(r.name),
      shortName: String(r.short_name),
      code: String(r.code),
      subgroup: String(r.subgroup ?? "Subgrupo 3"),
      weekAStartDate: String(r.week_a_start_date).slice(0, 10),
      isActive: Boolean(r.is_active),
      isArchived: Boolean(r.is_archived),
      createdAt: String(r.created_at),
    })),
    practiceLocations: (locRes.data ?? []).map((r) => ({
      id: String(r.id),
      name: String(r.name),
      address: String(r.address ?? ""),
      mapsUrl: String(r.maps_url ?? ""),
      defaultChecklist: Array.isArray(r.default_checklist)
        ? r.default_checklist.map(String)
        : [],
    })),
    subjects: (subRes.data ?? []).map((r) => ({
      id: String(r.id),
      semesterId: String(r.semester_id),
      name: String(r.name),
      professor: String(r.professor ?? ""),
      colorToken: r.color_token === "practice" ? "practice" : "theory",
      targetTopicsCount: Number(r.target_topics_count ?? 10),
      maxAbsences: r.max_absences != null ? Number(r.max_absences) : 6,
    })),
    classes: (clsRes.data ?? []).map((r) => ({
      id: String(r.id),
      semesterId: String(r.semester_id),
      subjectId: String(r.subject_id),
      locationId: r.location_id ? String(r.location_id) : null,
      dayOfWeek: Number(r.day_of_week) as ClassSession["dayOfWeek"],
      startTime: String(r.start_time).slice(0, 5),
      endTime: String(r.end_time).slice(0, 5),
      classType: r.class_type === "practice" ? "practice" : "theory",
      groupLabel: String(r.group_label ?? "TODOS"),
      frequency: (r.frequency as ClassSession["frequency"]) ?? "weekly",
      roomOrObs: String(r.room_or_obs ?? ""),
      professorOverride: r.professor_override ? String(r.professor_override) : undefined,
    })),
    checklistStates: (chkRes.data ?? []).map((r) => {
      const classId = String(r.class_id);
      const dateKey = String(r.date_key).slice(0, 10);
      return {
        id: `${classId}:${dateKey}`,
        classId,
        dateKey,
        checkedItems: Array.isArray(r.checked_items) ? r.checked_items.map(String) : [],
      };
    }),
    classAttendance: (attRes.data ?? []).map((r) => {
      const classId = String(r.class_id);
      const dateKey = String(r.date_key).slice(0, 10);
      return {
        id: `${classId}:${dateKey}`,
        semesterId: String(r.semester_id),
        subjectId: String(r.subject_id),
        classId,
        dateKey,
        status: (r.status === "absent" ? "absent" : "present") as AttendanceStatus,
        updatedAt: String(r.updated_at ?? new Date().toISOString()),
      };
    }),
    exams: (exmRes.data ?? []).map((r) => ({
      id: String(r.id),
      semesterId: String(r.semester_id),
      subjectId: String(r.subject_id),
      title: String(r.title),
      examDate: String(r.exam_date).slice(0, 10),
      examTime: String(r.exam_time ?? "08:00").slice(0, 5),
      room: String(r.room ?? "Sala a definir"),
    })),
    studyTopics: (topRes.data ?? []).map((r) => ({
      id: String(r.id),
      semesterId: String(r.semester_id),
      subjectId: String(r.subject_id),
      title: String(r.title),
      studiedAt: String(r.studied_at).slice(0, 10),
    })),
    reviews: (revRes.data ?? []).map((r) => ({
      id: String(r.id),
      semesterId: String(r.semester_id),
      topicId: String(r.topic_id),
      intervalDays: Number(r.interval_days) as 1 | 7 | 15,
      dueDate: String(r.due_date).slice(0, 10),
      completedAt: r.completed_at ? String(r.completed_at) : null,
    })),
    fieldNotes: (noteRes.data ?? []).map((r) => ({
      id: String(r.id),
      semesterId: String(r.semester_id ?? ""),
      subjectId: r.subject_id ? String(r.subject_id) : null,
      locationId: r.location_id ? String(r.location_id) : null,
      title: String(r.title),
      content: String(r.content ?? ""),
      tags: Array.isArray(r.tags) ? r.tags.map(String) : [],
      researchLater: Boolean(r.research_later),
      createdAt: String(r.created_at),
    })),
    freeWindowBlocks: (freeRes.data ?? []).map((r) => ({
      id: String(r.id),
      semesterId: String(r.semester_id),
      dayOfWeek: Number(r.day_of_week) as FreeWindowBlock["dayOfWeek"],
      startTime: String(r.start_time).slice(0, 5),
      endTime: String(r.end_time).slice(0, 5),
      category: (r.category as FreeBlockCategory) ?? "custom",
      title: String(r.title),
      recurrence: (r.recurrence as FreeBlockRecurrence) ?? "once",
      dateKey: r.date_key ? String(r.date_key).slice(0, 10) : null,
      subjectId: r.subject_id ? String(r.subject_id) : null,
      studyFormat: r.study_format ? (String(r.study_format) as StudyFormat) : null,
      examId: r.exam_id ? String(r.exam_id) : null,
      reviewId: r.review_id ? String(r.review_id) : null,
      subtypeLabel: String(r.subtype_label ?? ""),
      notes: String(r.notes ?? ""),
      completedDates: Array.isArray(r.completed_dates) ? r.completed_dates.map(String) : [],
      loggedMinutes: Number(r.logged_minutes ?? 0),
      focusLogs:
        r.focus_logs && typeof r.focus_logs === "object" && !Array.isArray(r.focus_logs)
          ? Object.fromEntries(
              Object.entries(r.focus_logs as Record<string, unknown>)
                .filter(([, v]) => Number.isFinite(Number(v)) && Number(v) > 0)
                .map(([k, v]) => [k, Math.round(Number(v))]),
            )
          : {},
      createdAt: String(r.created_at),
    })),
  };
}

async function deleteAllCloudRowsForUser(userId: string): Promise<void> {
  if (!supabase) return;
  const tables = [
    "free_window_blocks",
    "field_notes",
    "reviews",
    "study_topics",
    "exams",
    "class_attendance",
    "class_checklist_states",
    "classes",
    "subjects",
    "practice_locations",
    "semesters",
  ] as const;

  for (const table of tables) {
    const { error } = await supabase.from(table).delete().eq("user_id", userId);
    assertNoError(error);
  }
}

export async function clearCloudUserData(userId: string): Promise<void> {
  if (!supabase) return;
  updateSyncState({ status: "syncing", errorMessage: null });
  try {
    await deleteAllCloudRowsForUser(userId);
    updateSyncState({
      status: "synced",
      errorMessage: null,
      lastSyncedAt: new Date().toISOString(),
    });
  } catch (err) {
    updateSyncState({
      status: "error",
      errorMessage: err instanceof Error ? err.message : "Erro ao limpar dados na nuvem.",
    });
    throw err;
  }
}

export async function syncOnSignIn(
  userId: string,
  database: MedFlowDatabase = db,
): Promise<{ action: "started_clean" | "pulled_cloud" }> {
  if (!supabase) {
    return { action: "started_clean" };
  }

  const snapshot = await pullCloudToLocal(userId, database);
  const hasAnyCloudData =
    snapshot.semesters.length > 0 ||
    snapshot.practiceLocations.length > 0 ||
    snapshot.fieldNotes.length > 0 ||
    (snapshot.freeWindowBlocks?.length ?? 0) > 0;

  return { action: hasAnyCloudData ? "pulled_cloud" : "started_clean" };
}

export async function replaceCloudWithLocalReset(
  userId: string,
  database: MedFlowDatabase = db,
): Promise<void> {
  if (!supabase) return;
  updateSyncState({ status: "syncing", errorMessage: null });
  try {
    await deleteAllCloudRowsForUser(userId);

    const local = await readLocalSnapshot(database);
    const remapped = remapLegacyIdsToUuids(local);
    await replaceLocalSnapshot(remapped, database);
    await pushSnapshotToCloud(userId, remapped);
    updateSyncState({
      status: "synced",
      errorMessage: null,
      lastSyncedAt: new Date().toISOString(),
    });
  } catch (err) {
    updateSyncState({
      status: "error",
      errorMessage: err instanceof Error ? err.message : "Erro ao sincronizar reset.",
    });
  }
}

async function getAuthenticatedUserId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user?.id ?? null;
}

export async function runCloudMutation(
  task: (userId: string) => Promise<void>,
): Promise<void> {
  if (!supabase) return;
  const userId = await getAuthenticatedUserId();
  if (!userId) return;

  await enqueueSerializedSync(async () => {
    updateSyncState({ status: "syncing", errorMessage: null });
    try {
      await task(userId);
      updateSyncState({
        status: "synced",
        errorMessage: null,
        lastSyncedAt: new Date().toISOString(),
      });
    } catch (err) {
      updateSyncState({
        status: "error",
        errorMessage: err instanceof Error ? err.message : "Erro ao salvar alteração na nuvem.",
      });
    }
  });
}

export async function queueCloudOperation(
  operation: SyncOutboxOperation,
  database: MedFlowDatabase = db,
): Promise<void> {
  if (!supabase) return;
  const userId = await getAuthenticatedUserId();
  if (!userId) return;

  // Persist to outbox immediately before returning so offline/in-flight edits are never lost
  enqueueSyncOutbox(userId, operation);

  void enqueueSerializedSync(async () => {
    updateSyncState({ status: "syncing", errorMessage: null });
    try {
      await flushPendingOutbox(userId, { database });
      updateSyncState({
        status: "synced",
        errorMessage: null,
        lastSyncedAt: new Date().toISOString(),
      });
    } catch (err) {
      updateSyncState({
        status: "error",
        errorMessage: err instanceof Error ? err.message : "Erro ao salvar alteração na nuvem.",
      });
    }
  });
}

export const cloudMutations = {
  async upsertSemesters(semesters: Semester[], userId: string): Promise<void> {
    if (!supabase || semesters.length === 0) return;
    const { error } = await supabase
      .from("semesters")
      .upsert(semesters.map((s) => toSemesterRow(s, userId)), { onConflict: "id" });
    assertNoError(error);
  },
  async upsertLocation(loc: PracticeLocation, userId: string): Promise<void> {
    if (!supabase) return;
    const { error } = await supabase
      .from("practice_locations")
      .upsert(toLocationRow(loc, userId), { onConflict: "id" });
    assertNoError(error);
  },
  async upsertSubject(sub: Subject, userId: string): Promise<void> {
    if (!supabase) return;
    const { error } = await supabase
      .from("subjects")
      .upsert(toSubjectRow(sub, userId), { onConflict: "id" });
    assertNoError(error);
  },
  async upsertClass(cls: ClassSession, userId: string): Promise<void> {
    if (!supabase) return;
    const { error } = await supabase
      .from("classes")
      .upsert(toClassRow(cls, userId), { onConflict: "id" });
    assertNoError(error);
  },
  async upsertChecklist(cs: ChecklistState, userId: string): Promise<void> {
    if (!supabase) return;
    const { error } = await supabase
      .from("class_checklist_states")
      .upsert(toChecklistRow(cs, userId), { onConflict: "user_id,class_id,date_key" });
    assertNoError(error);
  },
  async upsertAttendance(att: ClassAttendance, userId: string): Promise<void> {
    if (!supabase) return;
    const { error } = await supabase
      .from("class_attendance")
      .upsert(toAttendanceRow(att, userId), { onConflict: "user_id,class_id,date_key" });
    assertNoError(error);
  },
  async deleteAttendance(classId: string, dateKey: string, userId: string): Promise<void> {
    if (!supabase) return;
    const { error } = await supabase
      .from("class_attendance")
      .delete()
      .eq("user_id", userId)
      .eq("class_id", classId)
      .eq("date_key", dateKey);
    assertNoError(error);
  },
  async upsertExam(exam: Exam, userId: string): Promise<void> {
    if (!supabase) return;
    const { error } = await supabase
      .from("exams")
      .upsert(toExamRow(exam, userId), { onConflict: "id" });
    assertNoError(error);
  },
  async upsertTopicAndReviews(
    topic: StudyTopic,
    reviews: SpacedReview[],
    userId: string,
  ): Promise<void> {
    if (!supabase) return;
    const { error: tErr } = await supabase
      .from("study_topics")
      .upsert(toTopicRow(topic, userId), { onConflict: "id" });
    assertNoError(tErr);
    if (reviews.length > 0) {
      const { error: rErr } = await supabase
        .from("reviews")
        .upsert(reviews.map((r) => toReviewRow(r, userId)), { onConflict: "id" });
      assertNoError(rErr);
    }
  },
  async upsertReview(review: SpacedReview, userId: string): Promise<void> {
    if (!supabase) return;
    const { error } = await supabase
      .from("reviews")
      .upsert(toReviewRow(review, userId), { onConflict: "id" });
    assertNoError(error);
  },
  async upsertFieldNote(note: FieldNote, userId: string): Promise<void> {
    if (!supabase) return;
    const { error } = await supabase
      .from("field_notes")
      .upsert(toFieldNoteRow(note, userId), { onConflict: "id" });
    assertNoError(error);
  },
  async upsertFreeWindowBlock(block: FreeWindowBlock, userId: string): Promise<void> {
    if (!supabase) return;
    const { error } = await supabase
      .from("free_window_blocks")
      .upsert(toFreeWindowBlockRow(block, userId), { onConflict: "id" });
    assertNoError(error);
  },
  async deleteById(
    table:
      | "practice_locations"
      | "subjects"
      | "classes"
      | "exams"
      | "study_topics"
      | "field_notes"
      | "free_window_blocks",
    id: string,
    userId: string,
  ): Promise<void> {
    if (!supabase) return;
    const { error } = await supabase
      .from(table)
      .delete()
      .eq("id", id)
      .eq("user_id", userId);
    assertNoError(error);
  },
};
