import { queueCloudOperation } from "../lib/cloudSync";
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
} from "../types/domain";
import { db, type MedFlowDatabase } from "./medflowDb";
import {
  deleteClassSession,
  deleteExam,
  deleteFieldNote,
  deleteFreeWindowBlock,
  deletePracticeLocation,
  deleteStudyTopic,
  deleteSubject,
  shouldSyncCloud,
} from "./repository";

export type DeletionTarget =
  | { kind: "location"; id: string }
  | { kind: "subject"; id: string }
  | { kind: "class"; id: string }
  | { kind: "exam"; id: string }
  | { kind: "topic"; id: string }
  | { kind: "fieldNote"; id: string }
  | { kind: "freeWindowBlock"; id: string };

/**
 * Every row a deletion removes or modifies (cascade deletes and FK set-null),
 * captured in its original state so the deletion can be undone.
 */
export interface DeletionSnapshot {
  practiceLocations: PracticeLocation[];
  subjects: Subject[];
  classes: ClassSession[];
  checklistStates: ChecklistState[];
  classAttendance: ClassAttendance[];
  exams: Exam[];
  studyTopics: StudyTopic[];
  reviews: SpacedReview[];
  fieldNotes: FieldNote[];
  freeWindowBlocks: FreeWindowBlock[];
}

function emptySnapshot(): DeletionSnapshot {
  return {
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
}

function present<T>(value: T | undefined): T[] {
  return value === undefined ? [] : [value];
}

function uniqueById<T extends { id: string }>(rows: T[]): T[] {
  return [...new Map(rows.map((row) => [row.id, row])).values()];
}

/** Reads the rows `deleteX` will remove or modify. Mirrors the cascades in repository.ts. */
export async function captureDeletionSnapshot(
  target: DeletionTarget,
  database: MedFlowDatabase = db,
): Promise<DeletionSnapshot> {
  const snapshot = emptySnapshot();
  const { id } = target;

  switch (target.kind) {
    case "location":
      snapshot.practiceLocations = present(await database.practiceLocations.get(id));
      snapshot.classes = await database.classes.where("locationId").equals(id).toArray();
      snapshot.fieldNotes = await database.fieldNotes.where("locationId").equals(id).toArray();
      break;

    case "subject": {
      snapshot.subjects = present(await database.subjects.get(id));
      snapshot.studyTopics = await database.studyTopics.where("subjectId").equals(id).toArray();
      const topicIds = snapshot.studyTopics.map((t) => t.id);
      snapshot.reviews =
        topicIds.length > 0 ? await database.reviews.where("topicId").anyOf(topicIds).toArray() : [];
      snapshot.classes = await database.classes.where("subjectId").equals(id).toArray();
      const classIds = snapshot.classes.map((c) => c.id);
      snapshot.checklistStates =
        classIds.length > 0
          ? await database.checklistStates.where("classId").anyOf(classIds).toArray()
          : [];
      snapshot.classAttendance = await database.classAttendance.where("subjectId").equals(id).toArray();
      snapshot.exams = await database.exams.where("subjectId").equals(id).toArray();
      snapshot.fieldNotes = await database.fieldNotes.where("subjectId").equals(id).toArray();
      const examIds = snapshot.exams.map((e) => e.id);
      const reviewIds = snapshot.reviews.map((r) => r.id);
      snapshot.freeWindowBlocks = uniqueById([
        ...(await database.freeWindowBlocks.where("subjectId").equals(id).toArray()),
        ...(examIds.length > 0
          ? await database.freeWindowBlocks.where("examId").anyOf(examIds).toArray()
          : []),
        ...(reviewIds.length > 0
          ? await database.freeWindowBlocks.where("reviewId").anyOf(reviewIds).toArray()
          : []),
      ]);
      break;
    }

    case "class":
      snapshot.classes = present(await database.classes.get(id));
      snapshot.checklistStates = await database.checklistStates.where("classId").equals(id).toArray();
      snapshot.classAttendance = await database.classAttendance.where("classId").equals(id).toArray();
      break;

    case "exam":
      snapshot.exams = present(await database.exams.get(id));
      snapshot.freeWindowBlocks = await database.freeWindowBlocks.where("examId").equals(id).toArray();
      snapshot.studyTopics = await database.studyTopics.where("examId").equals(id).toArray();
      break;

    case "topic": {
      snapshot.studyTopics = present(await database.studyTopics.get(id));
      snapshot.reviews = await database.reviews.where("topicId").equals(id).toArray();
      const reviewIds = snapshot.reviews.map((r) => r.id);
      snapshot.freeWindowBlocks =
        reviewIds.length > 0
          ? await database.freeWindowBlocks.where("reviewId").anyOf(reviewIds).toArray()
          : [];
      break;
    }

    case "fieldNote":
      snapshot.fieldNotes = present(await database.fieldNotes.get(id));
      break;

    case "freeWindowBlock":
      snapshot.freeWindowBlocks = present(await database.freeWindowBlocks.get(id));
      break;
  }

  return snapshot;
}

const deleters: Record<DeletionTarget["kind"], (id: string, database: MedFlowDatabase) => Promise<void>> = {
  location: deletePracticeLocation,
  subject: deleteSubject,
  class: deleteClassSession,
  exam: deleteExam,
  topic: deleteStudyTopic,
  fieldNote: deleteFieldNote,
  freeWindowBlock: deleteFreeWindowBlock,
};

/** Deletes the target and returns what is needed to undo it. */
export async function deleteWithSnapshot(
  target: DeletionTarget,
  database: MedFlowDatabase = db,
): Promise<DeletionSnapshot> {
  const snapshot = await captureDeletionSnapshot(target, database);
  await deleters[target.kind](target.id, database);
  return snapshot;
}

/**
 * Puts every captured row back (locally, then in the cloud outbox in FK order:
 * parents before children, then rows whose references were set to null).
 */
export async function restoreDeletionSnapshot(
  snapshot: DeletionSnapshot,
  database: MedFlowDatabase = db,
): Promise<void> {
  await database.transaction(
    "rw",
    [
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
      await database.practiceLocations.bulkPut(snapshot.practiceLocations);
      await database.subjects.bulkPut(snapshot.subjects);
      await database.classes.bulkPut(snapshot.classes);
      await database.checklistStates.bulkPut(snapshot.checklistStates);
      await database.classAttendance.bulkPut(snapshot.classAttendance);
      await database.exams.bulkPut(snapshot.exams);
      await database.studyTopics.bulkPut(snapshot.studyTopics);
      await database.reviews.bulkPut(snapshot.reviews);
      await database.fieldNotes.bulkPut(snapshot.fieldNotes);
      await database.freeWindowBlocks.bulkPut(snapshot.freeWindowBlocks);
    },
  );

  if (!shouldSyncCloud(database)) return;

  for (const location of snapshot.practiceLocations) {
    await queueCloudOperation({ type: "upsert_location", location }, database);
  }
  for (const subject of snapshot.subjects) {
    await queueCloudOperation({ type: "upsert_subject", subject }, database);
  }
  for (const classSession of snapshot.classes) {
    await queueCloudOperation({ type: "upsert_class", classSession }, database);
  }
  for (const exam of snapshot.exams) {
    await queueCloudOperation({ type: "upsert_exam", exam }, database);
  }
  const topicIds = new Set(snapshot.studyTopics.map((t) => t.id));
  for (const topic of snapshot.studyTopics) {
    const reviews = snapshot.reviews.filter((r) => r.topicId === topic.id);
    await queueCloudOperation({ type: "upsert_topic_and_reviews", topic, reviews }, database);
  }
  for (const review of snapshot.reviews.filter((r) => !topicIds.has(r.topicId))) {
    await queueCloudOperation({ type: "upsert_review", review }, database);
  }
  for (const attendance of snapshot.classAttendance) {
    await queueCloudOperation({ type: "upsert_attendance", attendance }, database);
  }
  for (const checklist of snapshot.checklistStates) {
    await queueCloudOperation({ type: "upsert_checklist", checklist }, database);
  }
  for (const note of snapshot.fieldNotes) {
    await queueCloudOperation({ type: "upsert_field_note", note }, database);
  }
  if (snapshot.freeWindowBlocks.length > 0) {
    await queueCloudOperation(
      { type: "upsert_free_window_blocks", blocks: snapshot.freeWindowBlocks },
      database,
    );
  }
}
