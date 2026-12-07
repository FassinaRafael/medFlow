import { db, type MedFlowDatabase } from "../db/medflowDb";
import type {
  ChecklistState,
  ClassSession,
  Exam,
  FieldNote,
  PracticeLocation,
  Semester,
  SpacedReview,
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
  exams: Exam[];
  studyTopics: StudyTopic[];
  reviews: SpacedReview[];
  fieldNotes: FieldNote[];
}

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
    semesterId: normalizeUuid(n.semesterId, idMap),
    subjectId: normalizeNullableUuid(n.subjectId, idMap),
    locationId: normalizeNullableUuid(n.locationId, idMap),
  }));

  return {
    semesters,
    practiceLocations,
    subjects,
    classes,
    checklistStates,
    exams,
    studyTopics,
    reviews,
    fieldNotes,
  };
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
    exams,
    studyTopics,
    reviews,
    fieldNotes,
  ] = await Promise.all([
    database.semesters.toArray(),
    database.practiceLocations.toArray(),
    database.subjects.toArray(),
    database.classes.toArray(),
    database.checklistStates.toArray(),
    database.exams.toArray(),
    database.studyTopics.toArray(),
    database.reviews.toArray(),
    database.fieldNotes.toArray(),
  ]);

  return {
    semesters,
    practiceLocations,
    subjects,
    classes,
    checklistStates,
    exams,
    studyTopics,
    reviews,
    fieldNotes,
  };
}

export async function replaceLocalSnapshot(
  snapshot: LocalSnapshot,
  database: MedFlowDatabase = db,
): Promise<void> {
  await database.transaction(
    "rw",
    [
      database.semesters,
      database.practiceLocations,
      database.subjects,
      database.classes,
      database.checklistStates,
      database.exams,
      database.studyTopics,
      database.reviews,
      database.fieldNotes,
    ],
    async () => {
      await database.semesters.clear();
      await database.practiceLocations.clear();
      await database.subjects.clear();
      await database.classes.clear();
      await database.checklistStates.clear();
      await database.exams.clear();
      await database.studyTopics.clear();
      await database.reviews.clear();
      await database.fieldNotes.clear();

      if (snapshot.semesters.length > 0) await database.semesters.bulkAdd(snapshot.semesters);
      if (snapshot.practiceLocations.length > 0) {
        await database.practiceLocations.bulkAdd(snapshot.practiceLocations);
      }
      if (snapshot.subjects.length > 0) await database.subjects.bulkAdd(snapshot.subjects);
      if (snapshot.classes.length > 0) await database.classes.bulkAdd(snapshot.classes);
      if (snapshot.checklistStates.length > 0) {
        await database.checklistStates.bulkAdd(snapshot.checklistStates);
      }
      if (snapshot.exams.length > 0) await database.exams.bulkAdd(snapshot.exams);
      if (snapshot.studyTopics.length > 0) await database.studyTopics.bulkAdd(snapshot.studyTopics);
      if (snapshot.reviews.length > 0) await database.reviews.bulkAdd(snapshot.reviews);
      if (snapshot.fieldNotes.length > 0) await database.fieldNotes.bulkAdd(snapshot.fieldNotes);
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
    semester_id: n.semesterId,
    subject_id: n.subjectId,
    location_id: n.locationId,
    title: n.title,
    content: n.content,
    tags: n.tags,
    research_later: n.researchLater,
    created_at: n.createdAt,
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
}

export async function pullCloudToLocal(
  userId: string,
  database: MedFlowDatabase = db,
): Promise<LocalSnapshot> {
  if (!supabase) {
    return readLocalSnapshot(database);
  }

  updateSyncState({ status: "syncing", errorMessage: null });
  try {
    const [semRes, locRes, subRes, clsRes, chkRes, exmRes, topRes, revRes, noteRes] =
      await Promise.all([
        supabase.from("semesters").select("*").eq("user_id", userId),
        supabase.from("practice_locations").select("*").eq("user_id", userId),
        supabase.from("subjects").select("*").eq("user_id", userId),
        supabase.from("classes").select("*").eq("user_id", userId),
        supabase.from("class_checklist_states").select("*").eq("user_id", userId),
        supabase.from("exams").select("*").eq("user_id", userId),
        supabase.from("study_topics").select("*").eq("user_id", userId),
        supabase.from("reviews").select("*").eq("user_id", userId),
        supabase.from("field_notes").select("*").eq("user_id", userId),
      ]);

    assertNoError(semRes.error);
    assertNoError(locRes.error);
    assertNoError(subRes.error);
    assertNoError(clsRes.error);
    assertNoError(chkRes.error);
    assertNoError(exmRes.error);
    assertNoError(topRes.error);
    assertNoError(revRes.error);
    assertNoError(noteRes.error);

    const snapshot: LocalSnapshot = {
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
    };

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
}

export async function syncOnSignIn(
  userId: string,
  database: MedFlowDatabase = db,
): Promise<{ action: "pushed_local" | "pulled_cloud" }> {
  if (!supabase) {
    return { action: "pushed_local" };
  }

  updateSyncState({ status: "syncing", errorMessage: null });
  try {
    const { data, error } = await supabase
      .from("semesters")
      .select("id")
      .eq("user_id", userId)
      .limit(1);
    assertNoError(error);

    if (!data || data.length === 0) {
      const current = await readLocalSnapshot(database);
      const remapped = remapLegacyIdsToUuids(current);
      await replaceLocalSnapshot(remapped, database);
      await pushSnapshotToCloud(userId, remapped);
      updateSyncState({
        status: "synced",
        errorMessage: null,
        lastSyncedAt: new Date().toISOString(),
      });
      return { action: "pushed_local" };
    }

    await pullCloudToLocal(userId, database);
    return { action: "pulled_cloud" };
  } catch (err) {
    updateSyncState({
      status: "error",
      errorMessage: err instanceof Error ? err.message : "Falha na sincronização inicial.",
    });
    throw err;
  }
}

export async function replaceCloudWithLocalReset(
  userId: string,
  database: MedFlowDatabase = db,
): Promise<void> {
  if (!supabase) return;
  updateSyncState({ status: "syncing", errorMessage: null });
  try {
    // Delete root tables (cascades or clears children)
    await supabase.from("field_notes").delete().eq("user_id", userId);
    await supabase.from("reviews").delete().eq("user_id", userId);
    await supabase.from("study_topics").delete().eq("user_id", userId);
    await supabase.from("exams").delete().eq("user_id", userId);
    await supabase.from("class_checklist_states").delete().eq("user_id", userId);
    await supabase.from("classes").delete().eq("user_id", userId);
    await supabase.from("subjects").delete().eq("user_id", userId);
    await supabase.from("practice_locations").delete().eq("user_id", userId);
    await supabase.from("semesters").delete().eq("user_id", userId);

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
  async deleteById(
    table:
      | "practice_locations"
      | "subjects"
      | "classes"
      | "exams"
      | "study_topics"
      | "field_notes",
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
