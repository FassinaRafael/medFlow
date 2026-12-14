import { buildInitialSeed } from "../data/seedData";
import {
  EMPTY_SNAPSHOT,
  generateUuid,
  queueCloudOperation,
  readLocalSnapshot,
  remapLegacyIdsToUuids,
  replaceLocalSnapshot,
  type LocalSnapshot,
} from "../lib/cloudSync";
import { buildGoogleMapsSearchUrl, toDateKey } from "../lib/dateUtils";
import { generateSpacedReviews } from "../lib/studyEngine";
import {
  attendanceInputSchema,
  classInputSchema,
  dateKeyPattern,
  detectedClassDraftSchema,
  examInputSchema,
  fieldNoteInputSchema,
  freeWindowBlockInputSchema,
  practiceLocationInputSchema,
  semesterInputSchema,
  studyTopicInputSchema,
  subjectInputSchema,
  type AttendanceStatus,
  type ClassAttendance,
  type ClassSession,
  type DetectedClassDraft,
  type Exam,
  type FieldNote,
  type FreeWindowBlock,
  type PracticeLocation,
  type Semester,
  type SpacedReview,
  type StudyTopic,
  type Subject,
} from "../types/domain";
import { db, type MedFlowDatabase } from "./medflowDb";

function newId(): string {
  return generateUuid();
}

export function shouldSyncCloud(database: MedFlowDatabase): boolean {
  return database === db;
}

let seedPromise: Promise<void> | null = null;

export async function seedIfEmpty(
  database: MedFlowDatabase = db,
  referenceDate = new Date(),
): Promise<void> {
  if (database === db && seedPromise) {
    return seedPromise;
  }

  const run = async (): Promise<void> => {
    const count = await database.semesters.count();
    if (count > 0) return;

    const seed = buildInitialSeed(referenceDate);
    await database.transaction(
      "rw",
      [
        database.semesters,
        database.practiceLocations,
        database.subjects,
        database.classes,
        database.exams,
        database.studyTopics,
        database.reviews,
        database.fieldNotes,
      ],
      async () => {
        const current = await database.semesters.count();
        if (current > 0) return;
        await database.semesters.bulkAdd(seed.semesters);
        await database.practiceLocations.bulkAdd(seed.practiceLocations);
        await database.subjects.bulkAdd(seed.subjects);
        await database.classes.bulkAdd(seed.classes);
        await database.exams.bulkAdd(seed.exams);
        await database.studyTopics.bulkAdd(seed.studyTopics);
        await database.reviews.bulkAdd(seed.reviews);
        await database.fieldNotes.bulkAdd(seed.fieldNotes);
      },
    );
  };

  if (database === db) {
    seedPromise = run().finally(() => {
      seedPromise = null;
    });
    return seedPromise;
  }
  return run();
}

export async function resetLocalToSeedOnly(
  database: MedFlowDatabase = db,
  referenceDate = new Date(),
): Promise<void> {
  const seed = buildInitialSeed(referenceDate);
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

      await database.semesters.bulkAdd(seed.semesters);
      await database.practiceLocations.bulkAdd(seed.practiceLocations);
      await database.subjects.bulkAdd(seed.subjects);
      await database.classes.bulkAdd(seed.classes);
      await database.exams.bulkAdd(seed.exams);
      await database.studyTopics.bulkAdd(seed.studyTopics);
      await database.reviews.bulkAdd(seed.reviews);
      await database.fieldNotes.bulkAdd(seed.fieldNotes);
    },
  );
}

export async function resetToSeed(
  database: MedFlowDatabase = db,
  referenceDate = new Date(),
): Promise<void> {
  const seed = buildInitialSeed(referenceDate);
  const remapped = remapLegacyIdsToUuids({
    ...seed,
    checklistStates: [],
    classAttendance: [],
  });
  await replaceLocalSnapshot(remapped, database);

  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "reset_to_seed" }, database);
  }
}

export async function clearAllData(database: MedFlowDatabase = db): Promise<void> {
  await replaceLocalSnapshot(EMPTY_SNAPSHOT, database);

  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "clear_all" }, database);
  }
}

// --- Semesters ---
export async function createSemester(
  input: {
    name: string;
    shortName: string;
    code: string;
    subgroup?: string;
    weekAStartDate: string;
    activate?: boolean;
    archivePrevious?: boolean;
  },
  database: MedFlowDatabase = db,
): Promise<Semester> {
  const parsed = semesterInputSchema.parse(input);
  const semester: Semester = {
    id: newId(),
    name: parsed.name,
    shortName: parsed.shortName,
    code: parsed.code.toUpperCase(),
    subgroup: parsed.subgroup,
    weekAStartDate: parsed.weekAStartDate,
    isActive: input.activate ?? true,
    isArchived: false,
    createdAt: new Date().toISOString(),
  };

  await database.transaction("rw", database.semesters, async () => {
    if (semester.isActive) {
      const existing = await database.semesters.toArray();
      for (const s of existing) {
        if (s.isActive) {
          await database.semesters.update(s.id, {
            isActive: false,
            isArchived: input.archivePrevious ? true : s.isArchived,
          });
        }
      }
    }
    await database.semesters.add(semester);
  });

  if (shouldSyncCloud(database)) {
    const all = await database.semesters.toArray();
    await queueCloudOperation({ type: "upsert_semesters", semesters: all }, database);
  }

  return semester;
}

export async function updateSemester(
  semesterId: string,
  updates: Partial<
    Pick<Semester, "name" | "shortName" | "code" | "subgroup" | "weekAStartDate" | "isArchived">
  >,
  database: MedFlowDatabase = db,
): Promise<void> {
  const existing = await database.semesters.get(semesterId);
  if (!existing) {
    throw new Error("Período não encontrado.");
  }

  const parsed = semesterInputSchema.parse({
    name: updates.name ?? existing.name,
    shortName: updates.shortName ?? existing.shortName,
    code: updates.code ?? existing.code,
    subgroup: updates.subgroup ?? existing.subgroup,
    weekAStartDate: updates.weekAStartDate ?? existing.weekAStartDate,
  });

  await database.semesters.update(semesterId, {
    name: parsed.name,
    shortName: parsed.shortName,
    code: parsed.code.toUpperCase(),
    subgroup: parsed.subgroup,
    weekAStartDate: parsed.weekAStartDate,
    ...(updates.isArchived !== undefined ? { isArchived: updates.isArchived } : {}),
  });

  if (shouldSyncCloud(database)) {
    const updated = await database.semesters.get(semesterId);
    if (updated) {
      await queueCloudOperation({ type: "upsert_semesters", semesters: [updated] }, database);
    }
  }
}

export async function activateSemester(
  semesterId: string,
  database: MedFlowDatabase = db,
): Promise<void> {
  await database.transaction("rw", database.semesters, async () => {
    const all = await database.semesters.toArray();
    for (const s of all) {
      if (s.id === semesterId) {
        await database.semesters.update(s.id, { isActive: true, isArchived: false });
      } else if (s.isActive) {
        await database.semesters.update(s.id, { isActive: false });
      }
    }
  });

  if (shouldSyncCloud(database)) {
    const all = await database.semesters.toArray();
    await queueCloudOperation({ type: "upsert_semesters", semesters: all }, database);
  }
}

export async function archiveSemester(
  semesterId: string,
  database: MedFlowDatabase = db,
): Promise<void> {
  const allBefore = await database.semesters.toArray();
  const otherUnarchived = allBefore.filter((s) => s.id !== semesterId && !s.isArchived);
  if (otherUnarchived.length === 0) {
    throw new Error(
      "Não é possível arquivar o único período ativo. Crie ou ative outro período antes.",
    );
  }

  await database.transaction("rw", database.semesters, async () => {
    await database.semesters.update(semesterId, { isArchived: true, isActive: false });
    if (!otherUnarchived.some((s) => s.isActive)) {
      await database.semesters.update(otherUnarchived[0].id, { isActive: true });
    }
  });

  if (shouldSyncCloud(database)) {
    const all = await database.semesters.toArray();
    await queueCloudOperation({ type: "upsert_semesters", semesters: all }, database);
  }
}

// --- Practice Locations ---
export async function savePracticeLocation(
  input: {
    id?: string;
    name: string;
    address: string;
    mapsUrl: string;
    defaultChecklist: string[];
  },
  database: MedFlowDatabase = db,
): Promise<PracticeLocation> {
  const parsed = practiceLocationInputSchema.parse(input);
  const location: PracticeLocation = {
    id: input.id ?? newId(),
    name: parsed.name,
    address: parsed.address,
    mapsUrl:
      parsed.mapsUrl.length > 0
        ? parsed.mapsUrl
        : buildGoogleMapsSearchUrl(parsed.name, parsed.address),
    defaultChecklist: parsed.defaultChecklist,
  };
  await database.practiceLocations.put(location);

  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "upsert_location", location }, database);
  }

  return location;
}

export async function deletePracticeLocation(
  locationId: string,
  database: MedFlowDatabase = db,
): Promise<void> {
  await database.transaction(
    "rw",
    [database.practiceLocations, database.classes, database.fieldNotes],
    async () => {
      await database.practiceLocations.delete(locationId);
      await database.classes.where("locationId").equals(locationId).modify({ locationId: null });
      await database.fieldNotes
        .where("locationId")
        .equals(locationId)
        .modify({ locationId: null });
    },
  );

  if (shouldSyncCloud(database)) {
    await queueCloudOperation(
      { type: "delete_by_id", table: "practice_locations", id: locationId },
      database,
    );
  }
}

// --- Subjects ---
export async function saveSubject(
  input: {
    id?: string;
    semesterId: string;
    name: string;
    professor: string;
    colorToken: "theory" | "practice";
    targetTopicsCount: number;
    maxAbsences?: number;
  },
  database: MedFlowDatabase = db,
): Promise<Subject> {
  const existing = input.id ? await database.subjects.get(input.id) : undefined;
  const parsed = subjectInputSchema.parse({
    ...input,
    maxAbsences: input.maxAbsences ?? existing?.maxAbsences ?? 6,
  });
  const subject: Subject = {
    id: input.id ?? newId(),
    semesterId: parsed.semesterId,
    name: parsed.name,
    professor: parsed.professor,
    colorToken: parsed.colorToken,
    targetTopicsCount: parsed.targetTopicsCount,
    maxAbsences: parsed.maxAbsences,
  };
  await database.subjects.put(subject);

  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "upsert_subject", subject }, database);
  }

  return subject;
}

export async function updateSubjectMaxAbsences(
  subjectId: string,
  maxAbsences: number,
  database: MedFlowDatabase = db,
): Promise<Subject> {
  if (!Number.isFinite(maxAbsences)) {
    throw new Error("Informe um limite de faltas válido.");
  }
  const existing = await database.subjects.get(subjectId);
  if (!existing) {
    throw new Error("Disciplina não encontrada.");
  }
  const safeMax = Math.max(1, Math.min(60, Math.round(maxAbsences)));
  const updated: Subject = {
    ...existing,
    maxAbsences: safeMax,
  };
  await database.subjects.put(updated);

  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "upsert_subject", subject: updated }, database);
  }

  return updated;
}

export async function deleteSubject(
  subjectId: string,
  database: MedFlowDatabase = db,
): Promise<void> {
  await database.transaction(
    "rw",
    [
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
      const topics = await database.studyTopics.where("subjectId").equals(subjectId).toArray();
      const topicIds = topics.map((t) => t.id);
      const reviewIds =
        topicIds.length > 0
          ? (await database.reviews.where("topicId").anyOf(topicIds).toArray()).map((r) => r.id)
          : [];
      if (topicIds.length > 0) {
        await database.reviews.where("topicId").anyOf(topicIds).delete();
      }
      const subjectClasses = await database.classes.where("subjectId").equals(subjectId).toArray();
      const classIds = subjectClasses.map((c) => c.id);
      if (classIds.length > 0) {
        await database.checklistStates.where("classId").anyOf(classIds).delete();
      }
      const subjectExams = await database.exams.where("subjectId").equals(subjectId).toArray();
      const examIds = subjectExams.map((e) => e.id);

      await database.classAttendance.where("subjectId").equals(subjectId).delete();
      await database.studyTopics.where("subjectId").equals(subjectId).delete();
      await database.exams.where("subjectId").equals(subjectId).delete();
      await database.classes.where("subjectId").equals(subjectId).delete();
      await database.fieldNotes.where("subjectId").equals(subjectId).modify({ subjectId: null });
      await database.freeWindowBlocks
        .where("subjectId")
        .equals(subjectId)
        .modify({ subjectId: null });
      if (examIds.length > 0) {
        await database.freeWindowBlocks.where("examId").anyOf(examIds).modify({ examId: null });
      }
      if (reviewIds.length > 0) {
        await database.freeWindowBlocks
          .where("reviewId")
          .anyOf(reviewIds)
          .modify({ reviewId: null });
      }
      await database.subjects.delete(subjectId);
    },
  );

  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "delete_by_id", table: "subjects", id: subjectId }, database);
  }
}

// --- Classes ---
export async function saveClassSession(
  input: Omit<ClassSession, "id"> & { id?: string },
  database: MedFlowDatabase = db,
): Promise<ClassSession> {
  const parsed = classInputSchema.parse(input);
  const cls: ClassSession = {
    id: input.id ?? newId(),
    semesterId: parsed.semesterId,
    subjectId: parsed.subjectId,
    locationId: parsed.locationId,
    dayOfWeek: parsed.dayOfWeek,
    startTime: parsed.startTime,
    endTime: parsed.endTime,
    classType: parsed.classType,
    groupLabel: parsed.groupLabel,
    frequency: parsed.frequency,
    roomOrObs: parsed.roomOrObs,
    professorOverride:
      parsed.professorOverride && parsed.professorOverride.length > 0
        ? parsed.professorOverride
        : undefined,
  };
  await database.classes.put(cls);

  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "upsert_class", classSession: cls }, database);
  }

  return cls;
}

export async function deleteClassSession(
  classId: string,
  database: MedFlowDatabase = db,
): Promise<void> {
  await database.transaction(
    "rw",
    [database.classes, database.checklistStates, database.classAttendance],
    async () => {
      await database.checklistStates.where("classId").equals(classId).delete();
      await database.classAttendance.where("classId").equals(classId).delete();
      await database.classes.delete(classId);
    },
  );

  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "delete_by_id", table: "classes", id: classId }, database);
  }
}

// --- Checklist State ---
export async function toggleChecklistItem(
  classId: string,
  dateKey: string,
  itemLabel: string,
  database: MedFlowDatabase = db,
): Promise<string[]> {
  const id = `${classId}:${dateKey}`;
  const existing = await database.checklistStates.get(id);
  const currentItems = existing?.checkedItems ?? [];
  const exists = currentItems.includes(itemLabel);
  const nextItems = exists
    ? currentItems.filter((item) => item !== itemLabel)
    : [...currentItems, itemLabel];

  const state = {
    id,
    classId,
    dateKey,
    checkedItems: nextItems,
  };

  await database.checklistStates.put(state);

  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "upsert_checklist", checklist: state }, database);
  }

  return nextItems;
}

// --- Class Attendance ---
export async function setClassAttendance(
  input: {
    semesterId: string;
    subjectId: string;
    classId: string;
    dateKey: string;
    status: AttendanceStatus | null;
  },
  database: MedFlowDatabase = db,
): Promise<ClassAttendance | null> {
  const id = `${input.classId}:${input.dateKey}`;

  if (input.status === null) {
    const cleanClassId = input.classId.trim();
    if (cleanClassId.length === 0 || !dateKeyPattern.test(input.dateKey)) {
      throw new Error("Dados inválidos para remover registro de frequência.");
    }
    const cleanId = `${cleanClassId}:${input.dateKey}`;
    await database.classAttendance.delete(cleanId);
    if (shouldSyncCloud(database)) {
      await queueCloudOperation(
        { type: "delete_attendance", classId: cleanClassId, dateKey: input.dateKey },
        database,
      );
    }
    return null;
  }

  const parsed = attendanceInputSchema.parse({
    semesterId: input.semesterId,
    subjectId: input.subjectId,
    classId: input.classId,
    dateKey: input.dateKey,
    status: input.status,
  });

  const record: ClassAttendance = {
    id,
    semesterId: parsed.semesterId,
    subjectId: parsed.subjectId,
    classId: parsed.classId,
    dateKey: parsed.dateKey,
    status: parsed.status,
    updatedAt: new Date().toISOString(),
  };

  await database.classAttendance.put(record);

  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "upsert_attendance", attendance: record }, database);
  }

  return record;
}

// --- Exams ---
export async function saveExam(
  input: Omit<Exam, "id"> & { id?: string },
  database: MedFlowDatabase = db,
): Promise<Exam> {
  const parsed = examInputSchema.parse(input);
  const exam: Exam = {
    id: input.id ?? newId(),
    semesterId: parsed.semesterId,
    subjectId: parsed.subjectId,
    title: parsed.title,
    examDate: parsed.examDate,
    examTime: parsed.examTime,
    room: parsed.room,
  };
  await database.exams.put(exam);

  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "upsert_exam", exam }, database);
  }

  return exam;
}

export async function deleteExam(examId: string, database: MedFlowDatabase = db): Promise<void> {
  await database.transaction(
    "rw",
    [database.exams, database.freeWindowBlocks, database.studyTopics],
    async () => {
      await database.freeWindowBlocks.where("examId").equals(examId).modify({ examId: null });
      await database.studyTopics.where("examId").equals(examId).modify({ examId: null });
      await database.exams.delete(examId);
    },
  );

  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "delete_by_id", table: "exams", id: examId }, database);
  }
}

// --- Study Topics & Spaced Reviews ---
export async function createStudyTopicWithReviews(
  input: Omit<StudyTopic, "id">,
  database: MedFlowDatabase = db,
): Promise<StudyTopic> {
  const [topic] = await createStudyTopicsWithReviews([input], database);
  return topic!;
}

/**
 * Creates several topics (each with its D+1/D+7/D+15 reviews) in one transaction:
 * either all are saved or none is.
 */
export async function createStudyTopicsWithReviews(
  inputs: ReadonlyArray<Omit<StudyTopic, "id">>,
  database: MedFlowDatabase = db,
): Promise<StudyTopic[]> {
  const entries = inputs.map((input) => {
    const parsed = studyTopicInputSchema.parse(input);
    const topic: StudyTopic = {
      id: newId(),
      semesterId: parsed.semesterId,
      subjectId: parsed.subjectId,
      examId: parsed.examId ?? null,
      title: parsed.title,
      studiedAt: parsed.studiedAt,
    };
    const reviews = generateSpacedReviews(topic.id, topic.semesterId, topic.studiedAt).map((r) => ({
      ...r,
      id: newId(),
    }));
    return { topic, reviews };
  });
  if (entries.length === 0) return [];

  await database.transaction("rw", [database.studyTopics, database.reviews], async () => {
    await database.studyTopics.bulkAdd(entries.map((e) => e.topic));
    await database.reviews.bulkAdd(entries.flatMap((e) => e.reviews));
  });

  if (shouldSyncCloud(database)) {
    for (const { topic, reviews } of entries) {
      await queueCloudOperation({ type: "upsert_topic_and_reviews", topic, reviews }, database);
    }
  }

  return entries.map((e) => e.topic);
}

export async function updateStudyTopicExam(
  topicId: string,
  examId: string | null,
  database: MedFlowDatabase = db,
): Promise<StudyTopic | null> {
  const existing = await database.studyTopics.get(topicId);
  if (!existing) return null;

  const normalized = examId && examId.trim().length > 0 ? examId.trim() : null;
  const updated: StudyTopic = { ...existing, examId: normalized };
  await database.studyTopics.put(updated);

  if (shouldSyncCloud(database)) {
    await queueCloudOperation(
      { type: "upsert_topic_and_reviews", topic: updated, reviews: [] },
      database,
    );
  }

  return updated;
}

export async function deleteStudyTopic(
  topicId: string,
  database: MedFlowDatabase = db,
): Promise<void> {
  await database.transaction(
    "rw",
    [database.studyTopics, database.reviews, database.freeWindowBlocks],
    async () => {
      const reviews = await database.reviews.where("topicId").equals(topicId).toArray();
      const reviewIds = reviews.map((r) => r.id);
      if (reviewIds.length > 0) {
        await database.freeWindowBlocks
          .where("reviewId")
          .anyOf(reviewIds)
          .modify({ reviewId: null });
      }
      await database.reviews.where("topicId").equals(topicId).delete();
      await database.studyTopics.delete(topicId);
    },
  );

  if (shouldSyncCloud(database)) {
    await queueCloudOperation(
      { type: "delete_by_id", table: "study_topics", id: topicId },
      database,
    );
  }
}

export async function toggleReviewCompleted(
  reviewId: string,
  now = new Date(),
  database: MedFlowDatabase = db,
): Promise<void> {
  const review = await database.reviews.get(reviewId);
  if (!review) return;
  const completedAt = review.completedAt ? null : now.toISOString();
  await database.reviews.update(reviewId, { completedAt });

  if (shouldSyncCloud(database)) {
    const updated = { ...review, completedAt };
    await queueCloudOperation({ type: "upsert_review", review: updated }, database);
  }
}

export async function rescheduleReview(
  reviewId: string,
  newDueDate: string,
  database: MedFlowDatabase = db,
): Promise<SpacedReview | null> {
  if (!dateKeyPattern.test(newDueDate)) {
    throw new Error("Data inválida para reagendamento.");
  }

  const review = await database.reviews.get(reviewId);
  if (!review) return null;

  await database.reviews.update(reviewId, {
    dueDate: newDueDate,
    completedAt: null,
  });

  const updated: SpacedReview = {
    ...review,
    dueDate: newDueDate,
    completedAt: null,
  };

  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "upsert_review", review: updated }, database);
  }

  return updated;
}

/**
 * Moves several reviews to new due dates in one transaction (used by
 * "Reorganizar atrasadas" and its undo). Keeps completedAt as it is.
 */
export async function setReviewDueDates(
  changes: ReadonlyArray<{ reviewId: string; dueDate: string }>,
  database: MedFlowDatabase = db,
): Promise<SpacedReview[]> {
  for (const change of changes) {
    if (!dateKeyPattern.test(change.dueDate)) {
      throw new Error("Data inválida para reagendamento.");
    }
  }

  const updated: SpacedReview[] = [];
  await database.transaction("rw", database.reviews, async () => {
    for (const change of changes) {
      const review = await database.reviews.get(change.reviewId);
      if (!review) continue;
      await database.reviews.update(review.id, { dueDate: change.dueDate });
      updated.push({ ...review, dueDate: change.dueDate });
    }
  });

  if (shouldSyncCloud(database)) {
    for (const review of updated) {
      await queueCloudOperation({ type: "upsert_review", review }, database);
    }
  }

  return updated;
}

// --- Field Notes ---
export async function saveFieldNote(
  input: Omit<FieldNote, "id" | "createdAt"> & { id?: string; createdAt?: string },
  database: MedFlowDatabase = db,
): Promise<FieldNote> {
  const parsed = fieldNoteInputSchema.parse(input);
  const note: FieldNote = {
    id: input.id ?? newId(),
    semesterId: parsed.semesterId,
    subjectId: parsed.subjectId,
    locationId: parsed.locationId,
    title: parsed.title,
    content: parsed.content,
    tags: parsed.tags,
    researchLater: parsed.researchLater,
    createdAt: input.createdAt ?? new Date().toISOString(),
    practiceDate: parsed.practiceDate,
    needsReview: parsed.needsReview,
  };
  await database.fieldNotes.put(note);

  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "upsert_field_note", note }, database);
  }

  return note;
}

/** Saves several notes in one transaction: if any fails validation or the write, none is saved. */
export async function saveFieldNotes(
  inputs: Array<Omit<FieldNote, "id" | "createdAt">>,
  database: MedFlowDatabase = db,
): Promise<FieldNote[]> {
  const createdAt = new Date().toISOString();
  const notes: FieldNote[] = inputs.map((input) => {
    const parsed = fieldNoteInputSchema.parse(input);
    return {
      id: newId(),
      semesterId: parsed.semesterId,
      subjectId: parsed.subjectId,
      locationId: parsed.locationId,
      title: parsed.title,
      content: parsed.content,
      tags: parsed.tags,
      researchLater: parsed.researchLater,
      createdAt,
      practiceDate: parsed.practiceDate,
      needsReview: parsed.needsReview,
    };
  });
  await database.transaction("rw", database.fieldNotes, () => database.fieldNotes.bulkPut(notes));

  if (shouldSyncCloud(database)) {
    for (const note of notes) {
      await queueCloudOperation({ type: "upsert_field_note", note }, database);
    }
  }

  return notes;
}

export async function deleteFieldNote(
  noteId: string,
  database: MedFlowDatabase = db,
): Promise<void> {
  await database.fieldNotes.delete(noteId);

  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "delete_by_id", table: "field_notes", id: noteId }, database);
  }
}

// --- Free Window Planned Blocks ---
export async function saveFreeWindowBlock(
  input: Omit<FreeWindowBlock, "id" | "createdAt"> & { id?: string; createdAt?: string },
  database: MedFlowDatabase = db,
): Promise<FreeWindowBlock> {
  const existing = input.id ? await database.freeWindowBlocks.get(input.id) : undefined;
  const parsed = freeWindowBlockInputSchema.parse({
    ...input,
    focusLogs: input.focusLogs ?? existing?.focusLogs ?? {},
  });
  const block: FreeWindowBlock = {
    id: input.id ?? newId(),
    semesterId: parsed.semesterId,
    dayOfWeek: parsed.dayOfWeek,
    startTime: parsed.startTime,
    endTime: parsed.endTime,
    category: parsed.category,
    title: parsed.title,
    recurrence: parsed.recurrence,
    dateKey: parsed.recurrence === "once" ? parsed.dateKey : null,
    subjectId: parsed.subjectId,
    studyFormat: parsed.studyFormat,
    examId: parsed.examId,
    reviewId: parsed.reviewId,
    subtypeLabel: parsed.subtypeLabel,
    notes: parsed.notes,
    completedDates: parsed.completedDates,
    loggedMinutes: parsed.loggedMinutes,
    focusLogs: parsed.focusLogs,
    createdAt: input.createdAt ?? existing?.createdAt ?? new Date().toISOString(),
  };

  await database.freeWindowBlocks.put(block);

  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "upsert_free_window_block", block }, database);
  }

  return block;
}

export async function saveFreeWindowBlocksBatch(
  inputs: Array<Omit<FreeWindowBlock, "id" | "createdAt">>,
  database: MedFlowDatabase = db,
): Promise<FreeWindowBlock[]> {
  if (inputs.length === 0) return [];
  const nowIso = new Date().toISOString();
  const blocks: FreeWindowBlock[] = inputs.map((input) => {
    const parsed = freeWindowBlockInputSchema.parse(input);
    return {
      id: newId(),
      semesterId: parsed.semesterId,
      dayOfWeek: parsed.dayOfWeek,
      startTime: parsed.startTime,
      endTime: parsed.endTime,
      category: parsed.category,
      title: parsed.title,
      recurrence: parsed.recurrence,
      dateKey: parsed.recurrence === "once" ? parsed.dateKey : null,
      subjectId: parsed.subjectId,
      studyFormat: parsed.studyFormat,
      examId: parsed.examId,
      reviewId: parsed.reviewId,
      subtypeLabel: parsed.subtypeLabel,
      notes: parsed.notes,
      completedDates: parsed.completedDates,
      loggedMinutes: parsed.loggedMinutes,
      focusLogs: parsed.focusLogs,
      createdAt: nowIso,
    };
  });

  await database.freeWindowBlocks.bulkAdd(blocks);

  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "upsert_free_window_blocks", blocks }, database);
  }

  return blocks;
}

export async function deleteFreeWindowBlock(
  blockId: string,
  database: MedFlowDatabase = db,
): Promise<void> {
  await database.freeWindowBlocks.delete(blockId);

  if (shouldSyncCloud(database)) {
    await queueCloudOperation(
      { type: "delete_by_id", table: "free_window_blocks", id: blockId },
      database,
    );
  }
}

export async function toggleFreeWindowBlockCompleted(
  blockId: string,
  dateKey: string,
  database: MedFlowDatabase = db,
): Promise<FreeWindowBlock | null> {
  const existing = await database.freeWindowBlocks.get(blockId);
  if (!existing) return null;

  const set = new Set(existing.completedDates ?? []);
  if (set.has(dateKey)) {
    set.delete(dateKey);
  } else {
    set.add(dateKey);
  }

  const updated: FreeWindowBlock = {
    ...existing,
    completedDates: Array.from(set),
  };
  await database.freeWindowBlocks.put(updated);

  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "upsert_free_window_block", block: updated }, database);
  }

  return updated;
}

export async function logFreeWindowBlockMinutes(
  blockId: string,
  addedMinutes: number,
  dateKey: string = toDateKey(new Date()),
  database: MedFlowDatabase = db,
): Promise<FreeWindowBlock | null> {
  const existing = await database.freeWindowBlocks.get(blockId);
  if (!existing) return null;

  const safeAdded = Math.max(0, Math.round(addedMinutes));
  const existingLogs = existing.focusLogs ?? {};
  const hasPositiveEntries = Object.values(existingLogs).some(
    (mins) => typeof mins === "number" && Number.isFinite(mins) && mins > 0,
  );
  const nextFocusLogs: Record<string, number> = { ...existingLogs };
  if (!hasPositiveEntries && (existing.loggedMinutes ?? 0) > 0) {
    const parsedCreated = new Date(existing.createdAt);
    const createdFallback = Number.isNaN(parsedCreated.getTime())
      ? dateKey
      : toDateKey(parsedCreated);
    const fallbackDate =
      existing.dateKey ||
      existing.completedDates?.[existing.completedDates.length - 1] ||
      createdFallback;
    if (fallbackDate) {
      nextFocusLogs[fallbackDate] = Math.round(existing.loggedMinutes);
    }
  }
  if (safeAdded > 0) {
    nextFocusLogs[dateKey] = (nextFocusLogs[dateKey] ?? 0) + safeAdded;
  }

  const updated: FreeWindowBlock = {
    ...existing,
    loggedMinutes: (existing.loggedMinutes ?? 0) + safeAdded,
    focusLogs: nextFocusLogs,
  };
  await database.freeWindowBlocks.put(updated);

  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "upsert_free_window_block", block: updated }, database);
  }

  return updated;
}

export type ImportSemesterBatchInput =
  | {
      mode?: "new";
      semesterName: string;
      shortName: string;
      code: string;
      subgroup: string;
      weekAStartDate: string;
      archivePrevious: boolean;
      drafts: DetectedClassDraft[];
    }
  | {
      mode: "existing";
      existingSemesterId: string;
      replaceExistingClasses?: boolean;
      drafts: DetectedClassDraft[];
    };

export function shouldCreatePracticeLocation(locationName: string): boolean {
  const normalized = locationName
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (normalized.length === 0) return false;
  return (
    normalized !== "sala de aula" &&
    normalized !== "nao informado" &&
    normalized !== "a definir" &&
    normalized !== "-" &&
    normalized !== "sem local"
  );
}

// --- Batch Import (Screen 7) ---
export async function importSemesterBatch(
  input: ImportSemesterBatchInput,
  database: MedFlowDatabase = db,
): Promise<{
  semester: Semester;
  classesCreated: number;
  subjectsCreated: number;
  locationsCreated: number;
}> {
  const selectedDrafts = input.drafts
    .filter((d) => d.selected)
    .map((d) => detectedClassDraftSchema.parse(d));

  if (selectedDrafts.length === 0) {
    throw new Error("Selecione ao menos uma aula para importar.");
  }

  let targetSemester: Semester;
  let subjectsCreated = 0;
  let classesCreated = 0;
  let locationsCreated = 0;
  let replacedClassIds: string[] = [];

  if (input.mode === "existing") {
    const existingSem = await database.semesters.get(input.existingSemesterId);
    if (!existingSem) {
      throw new Error("Período selecionado não encontrado.");
    }
    targetSemester = {
      ...existingSem,
      isActive: true,
      isArchived: false,
    };

    await database.transaction(
      "rw",
      [
        database.semesters,
        database.practiceLocations,
        database.subjects,
        database.classes,
        database.checklistStates,
        database.classAttendance,
      ],
      async () => {
        const allSemesters = await database.semesters.toArray();
        for (const s of allSemesters) {
          if (s.id === targetSemester.id) {
            await database.semesters.update(s.id, { isActive: true, isArchived: false });
          } else if (s.isActive) {
            await database.semesters.update(s.id, { isActive: false });
          }
        }

        if (input.replaceExistingClasses) {
          const oldClasses = await database.classes
            .where("semesterId")
            .equals(targetSemester.id)
            .toArray();
          replacedClassIds = oldClasses.map((c) => c.id);
          if (replacedClassIds.length > 0) {
            await database.checklistStates.where("classId").anyOf(replacedClassIds).delete();
            await database.classAttendance.where("classId").anyOf(replacedClassIds).delete();
            await database.classes.where("semesterId").equals(targetSemester.id).delete();
          }
        }

        const existingSubjects = await database.subjects
          .where("semesterId")
          .equals(targetSemester.id)
          .toArray();
        const subjectByName = new Map<string, Subject>(
          existingSubjects.map((sub) => [sub.name.trim().toLowerCase(), sub]),
        );

        const existingLocations = await database.practiceLocations.toArray();
        const locationByName = new Map<string, PracticeLocation>(
          existingLocations.map((loc) => [loc.name.trim().toLowerCase(), loc]),
        );

        for (const draft of selectedDrafts) {
          const subjKey = draft.subjectName.trim().toLowerCase();
          let subject = subjectByName.get(subjKey);
          if (!subject) {
            subject = {
              id: newId(),
              semesterId: targetSemester.id,
              name: draft.subjectName.trim(),
              professor: draft.professor.trim() || "A definir",
              colorToken: draft.classType,
              targetTopicsCount: 10,
              maxAbsences: 6,
            };
            await database.subjects.add(subject);
            subjectByName.set(subjKey, subject);
            subjectsCreated += 1;
          }

          let locationId: string | null = null;
          const locName = draft.locationName.trim();
          if (draft.classType === "practice" && shouldCreatePracticeLocation(locName)) {
            const existingLoc = locationByName.get(locName.toLowerCase());
            if (existingLoc) {
              locationId = existingLoc.id;
            } else {
              const newLoc: PracticeLocation = {
                id: newId(),
                name: locName,
                address: "",
                mapsUrl: buildGoogleMapsSearchUrl(locName),
                defaultChecklist: ["Jaleco branco", "Estetoscópio", "Crachá da faculdade"],
              };
              await database.practiceLocations.add(newLoc);
              locationByName.set(locName.toLowerCase(), newLoc);
              locationId = newLoc.id;
              locationsCreated += 1;
            }
          }

          const cls: ClassSession = {
            id: newId(),
            semesterId: targetSemester.id,
            subjectId: subject.id,
            locationId,
            dayOfWeek: draft.dayOfWeek,
            startTime: draft.startTime,
            endTime: draft.endTime,
            classType: draft.classType,
            groupLabel: draft.groupLabel,
            frequency: draft.frequency,
            roomOrObs: draft.roomOrObs || locName || "Sala de aula",
            professorOverride: draft.professor.trim() || undefined,
          };
          await database.classes.add(cls);
          classesCreated += 1;
        }
      },
    );
  } else {
    const parsedSem = semesterInputSchema.parse({
      name: input.semesterName,
      shortName: input.shortName,
      code: input.code,
      subgroup: input.subgroup,
      weekAStartDate: input.weekAStartDate,
    });

    targetSemester = {
      id: newId(),
      name: parsedSem.name,
      shortName: parsedSem.shortName,
      code: parsedSem.code.toUpperCase(),
      subgroup: parsedSem.subgroup,
      weekAStartDate: parsedSem.weekAStartDate,
      isActive: true,
      isArchived: false,
      createdAt: new Date().toISOString(),
    };

    await database.transaction(
      "rw",
      [database.semesters, database.practiceLocations, database.subjects, database.classes],
      async () => {
        const existingSemesters = await database.semesters.toArray();
        for (const s of existingSemesters) {
          if (s.isActive) {
            await database.semesters.update(s.id, {
              isActive: false,
              isArchived: input.archivePrevious ? true : s.isArchived,
            });
          }
        }
        await database.semesters.add(targetSemester);

        const existingLocations = await database.practiceLocations.toArray();
        const locationByName = new Map<string, PracticeLocation>(
          existingLocations.map((loc) => [loc.name.trim().toLowerCase(), loc]),
        );

        const subjectByName = new Map<string, Subject>();

        for (const draft of selectedDrafts) {
          const subjKey = draft.subjectName.trim().toLowerCase();
          let subject = subjectByName.get(subjKey);
          if (!subject) {
            subject = {
              id: newId(),
              semesterId: targetSemester.id,
              name: draft.subjectName.trim(),
              professor: draft.professor.trim() || "A definir",
              colorToken: draft.classType,
              targetTopicsCount: 10,
              maxAbsences: 6,
            };
            await database.subjects.add(subject);
            subjectByName.set(subjKey, subject);
            subjectsCreated += 1;
          }

          let locationId: string | null = null;
          const locName = draft.locationName.trim();
          if (draft.classType === "practice" && shouldCreatePracticeLocation(locName)) {
            const existingLoc = locationByName.get(locName.toLowerCase());
            if (existingLoc) {
              locationId = existingLoc.id;
            } else {
              const newLoc: PracticeLocation = {
                id: newId(),
                name: locName,
                address: "",
                mapsUrl: buildGoogleMapsSearchUrl(locName),
                defaultChecklist: ["Jaleco branco", "Estetoscópio", "Crachá da faculdade"],
              };
              await database.practiceLocations.add(newLoc);
              locationByName.set(locName.toLowerCase(), newLoc);
              locationId = newLoc.id;
              locationsCreated += 1;
            }
          }

          const cls: ClassSession = {
            id: newId(),
            semesterId: targetSemester.id,
            subjectId: subject.id,
            locationId,
            dayOfWeek: draft.dayOfWeek,
            startTime: draft.startTime,
            endTime: draft.endTime,
            classType: draft.classType,
            groupLabel: draft.groupLabel,
            frequency: draft.frequency,
            roomOrObs: draft.roomOrObs || locName || "Sala de aula",
            professorOverride: draft.professor.trim() || undefined,
          };
          await database.classes.add(cls);
          classesCreated += 1;
        }
      },
    );
  }

  if (shouldSyncCloud(database)) {
    for (const classId of replacedClassIds) {
      await queueCloudOperation({ type: "delete_by_id", table: "classes", id: classId }, database);
    }
    const snap = await readLocalSnapshot(database);
    await queueCloudOperation({ type: "push_snapshot", snapshot: snap }, database);
  }

  return { semester: targetSemester, classesCreated, subjectsCreated, locationsCreated };
}

export async function exportBackupJson(database: MedFlowDatabase = db): Promise<string> {
  const snapshot = await readLocalSnapshot(database);

  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      version: 1,
      data: snapshot,
    },
    null,
    2,
  );
}

/**
 * Replaces every local table with a validated backup (see `parseBackupJson`).
 * When signed in, the cloud copy is wiped and re-filled with the backup so
 * both sides match.
 */
export async function restoreBackupSnapshot(
  snapshot: LocalSnapshot,
  database: MedFlowDatabase = db,
): Promise<void> {
  const remapped = remapLegacyIdsToUuids(snapshot);
  await replaceLocalSnapshot(remapped, database);

  if (shouldSyncCloud(database)) {
    await queueCloudOperation({ type: "clear_all" }, database);
    await queueCloudOperation({ type: "push_snapshot", snapshot: remapped }, database);
  }
}
