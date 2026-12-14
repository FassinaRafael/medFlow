import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  deleteWithSnapshot,
  restoreDeletionSnapshot,
  type DeletionTarget,
} from "../../db/deletionUndo";
import { MedFlowDatabase } from "../../db/medflowDb";
import { createStudyTopicWithReviews, saveFreeWindowBlock, seedIfEmpty } from "../../db/repository";

const TABLES = [
  "practiceLocations",
  "subjects",
  "classes",
  "checklistStates",
  "classAttendance",
  "exams",
  "studyTopics",
  "reviews",
  "fieldNotes",
  "freeWindowBlocks",
] as const;

async function dumpAll(database: MedFlowDatabase): Promise<Record<string, unknown[]>> {
  const dump: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    const rows = (await database[table].toArray()) as Array<{ id: string }>;
    dump[table] = rows.sort((a, b) => a.id.localeCompare(b.id));
  }
  return dump;
}

describe("deletion undo", () => {
  let testDb: MedFlowDatabase;

  beforeEach(async () => {
    testDb = new MedFlowDatabase(`medflow_undo_${Math.random().toString(36).slice(2)}`);
    await seedIfEmpty(testDb, new Date("2026-08-10T09:00:00"));
  });

  afterEach(async () => {
    await testDb.delete();
  });

  async function expectRoundTrip(target: DeletionTarget): Promise<void> {
    const before = await dumpAll(testDb);
    const snapshot = await deleteWithSnapshot(target, testDb);
    const afterDelete = await dumpAll(testDb);
    expect(afterDelete).not.toEqual(before);

    await restoreDeletionSnapshot(snapshot, testDb);
    expect(await dumpAll(testDb)).toEqual(before);
  }

  it("restores a subject with its cascade (classes, topics, reviews, exams, attendance, links)", async () => {
    const subjects = await testDb.subjects.toArray();
    // Pick the subject that touches the most rows so the cascade is exercised.
    let target = subjects[0];
    let bestScore = -1;
    for (const subject of subjects) {
      const score =
        (await testDb.classes.where("subjectId").equals(subject.id).count()) +
        (await testDb.studyTopics.where("subjectId").equals(subject.id).count()) +
        (await testDb.exams.where("subjectId").equals(subject.id).count()) +
        (await testDb.fieldNotes.where("subjectId").equals(subject.id).count());
      if (score > bestScore) {
        bestScore = score;
        target = subject;
      }
    }
    expect(bestScore).toBeGreaterThan(0);
    await expectRoundTrip({ kind: "subject", id: target.id });
  });

  it("restores a practice location and re-links classes and notes", async () => {
    const classes = await testDb.classes.toArray();
    const linked = classes.find((c) => c.locationId);
    expect(linked?.locationId).toBeTruthy();
    await expectRoundTrip({ kind: "location", id: linked!.locationId! });
  });

  it("restores a class session", async () => {
    const [first] = await testDb.classes.toArray();
    await expectRoundTrip({ kind: "class", id: first.id });
  });

  it("restores an exam", async () => {
    const [first] = await testDb.exams.toArray();
    expect(first).toBeDefined();
    await expectRoundTrip({ kind: "exam", id: first.id });
  });

  it("restores a study topic with its reviews", async () => {
    const [first] = await testDb.studyTopics.toArray();
    expect(first).toBeDefined();
    await expectRoundTrip({ kind: "topic", id: first.id });
  });

  it("restores a field note", async () => {
    const [first] = await testDb.fieldNotes.toArray();
    await expectRoundTrip({ kind: "fieldNote", id: first.id });
  });

  it("restores a free window block", async () => {
    const [semester] = await testDb.semesters.toArray();
    const block = await saveFreeWindowBlock(
      {
        semesterId: semester.id,
        dayOfWeek: 2,
        startTime: "08:00",
        endTime: "09:00",
        category: "study",
        title: "Bloco de estudo",
        recurrence: "once",
        dateKey: "2026-08-11",
        subjectId: null,
        studyFormat: null,
        examId: null,
        reviewId: null,
        subtypeLabel: "",
        notes: "",
        completedDates: [],
        loggedMinutes: 0,
      },
      testDb,
    );
    await expectRoundTrip({ kind: "freeWindowBlock", id: block.id });
  });

  it("restores studyTopics.examId when an exam deletion is undone", async () => {
    const [exam] = await testDb.exams.toArray();
    const topic = await createStudyTopicWithReviews(
      {
        semesterId: exam.semesterId,
        subjectId: exam.subjectId,
        examId: exam.id,
        title: "Tema vinculado à prova",
        studiedAt: "2026-08-10",
      },
      testDb,
    );
    expect(topic.examId).toBe(exam.id);

    await expectRoundTrip({ kind: "exam", id: exam.id });
    expect((await testDb.studyTopics.get(topic.id))?.examId).toBe(exam.id);
  });
});
