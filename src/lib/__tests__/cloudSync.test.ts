import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { buildInitialSeed } from "../../data/seedData";
import { MedFlowDatabase } from "../../db/medflowDb";
import { seedIfEmpty } from "../../db/repository";
import {
  clearSyncOutbox,
  EMPTY_SNAPSHOT,
  enqueueSyncOutbox,
  flushPendingOutbox,
  fromFieldNoteRow,
  isUuid,
  pullCloudToLocal,
  readLocalSnapshot,
  readSyncOutbox,
  remapLegacyIdsToUuids,
  replaceLocalSnapshot,
  toFieldNoteRow,
  toTopicRow,
  type SyncOutboxOperation,
} from "../cloudSync";

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe("cloudSync", () => {
  it("remaps all legacy seed IDs to valid UUIDs while preserving foreign keys", () => {
    const seed = buildInitialSeed(new Date("2026-08-10T08:00:00"));
    const sampleClass = seed.classes[0]!;
    const remapped = remapLegacyIdsToUuids({
      ...seed,
      checklistStates: [
        {
          id: `${sampleClass.id}:2026-08-10`,
          classId: sampleClass.id,
          dateKey: "2026-08-10",
          checkedItems: ["Jaleco branco"],
        },
      ],
      classAttendance: [
        {
          id: `${sampleClass.id}:2026-08-10`,
          semesterId: sampleClass.semesterId,
          subjectId: sampleClass.subjectId,
          classId: sampleClass.id,
          dateKey: "2026-08-10",
          status: "absent",
          updatedAt: "2026-08-10T10:00:00.000Z",
        },
      ],
    });

    const semesterIds = new Set(remapped.semesters.map((s) => s.id));
    const locationIds = new Set(remapped.practiceLocations.map((l) => l.id));
    const subjectIds = new Set(remapped.subjects.map((s) => s.id));
    const classIds = new Set(remapped.classes.map((c) => c.id));
    const topicIds = new Set(remapped.studyTopics.map((t) => t.id));

    for (const s of remapped.semesters) expect(isUuid(s.id)).toBe(true);
    for (const l of remapped.practiceLocations) expect(isUuid(l.id)).toBe(true);
    for (const sub of remapped.subjects) {
      expect(isUuid(sub.id)).toBe(true);
      expect(semesterIds.has(sub.semesterId)).toBe(true);
    }
    for (const cls of remapped.classes) {
      expect(isUuid(cls.id)).toBe(true);
      expect(semesterIds.has(cls.semesterId)).toBe(true);
      expect(subjectIds.has(cls.subjectId)).toBe(true);
      if (cls.locationId) expect(locationIds.has(cls.locationId)).toBe(true);
    }
    for (const chk of remapped.checklistStates) {
      expect(classIds.has(chk.classId)).toBe(true);
      expect(chk.id).toBe(`${chk.classId}:${chk.dateKey}`);
    }
    expect(remapped.classAttendance).toHaveLength(1);
    for (const att of remapped.classAttendance ?? []) {
      expect(semesterIds.has(att.semesterId)).toBe(true);
      expect(subjectIds.has(att.subjectId)).toBe(true);
      expect(classIds.has(att.classId)).toBe(true);
      expect(att.id).toBe(`${att.classId}:${att.dateKey}`);
    }
    expect(EMPTY_SNAPSHOT.classAttendance).toEqual([]);
    for (const rev of remapped.reviews) {
      expect(isUuid(rev.id)).toBe(true);
      expect(semesterIds.has(rev.semesterId)).toBe(true);
      expect(topicIds.has(rev.topicId)).toBe(true);
    }
    for (const note of remapped.fieldNotes) {
      expect(isUuid(note.id)).toBe(true);
      expect(semesterIds.has(note.semesterId)).toBe(true);
      if (note.locationId) expect(locationIds.has(note.locationId)).toBe(true);
      if (note.subjectId) expect(subjectIds.has(note.subjectId)).toBe(true);
    }
  });

  it("preserves empty semesterId on fieldNotes in remapLegacyIdsToUuids without inventing fake UUIDs", () => {
    const remapped = remapLegacyIdsToUuids({
      ...EMPTY_SNAPSHOT,
      fieldNotes: [
        {
          id: "legacy-note-1",
          semesterId: "",
          subjectId: null,
          locationId: null,
          title: "Nota órfã",
          content: "Conteúdo",
          tags: [],
          researchLater: false,
          createdAt: "2026-08-10T10:00:00.000Z",
        },
      ],
    });

    expect(remapped.fieldNotes).toHaveLength(1);
    expect(isUuid(remapped.fieldNotes[0]!.id)).toBe(true);
    expect(remapped.fieldNotes[0]!.semesterId).toBe("");
  });

  it("clears a seeded database completely when replacing with EMPTY_SNAPSHOT", async () => {
    const testDb = new MedFlowDatabase(`medflow_sync_test_${Math.random().toString(36).slice(2)}`);
    try {
      await seedIfEmpty(testDb, new Date("2026-08-10T08:00:00"));
      const before = await readLocalSnapshot(testDb);
      expect(before.semesters.length).toBeGreaterThan(0);

      await replaceLocalSnapshot(EMPTY_SNAPSHOT, testDb);
      const after = await readLocalSnapshot(testDb);

      expect(after.semesters).toHaveLength(0);
      expect(after.practiceLocations).toHaveLength(0);
      expect(after.subjects).toHaveLength(0);
      expect(after.classes).toHaveLength(0);
      expect(after.checklistStates).toHaveLength(0);
      expect(after.exams).toHaveLength(0);
      expect(after.studyTopics).toHaveLength(0);
      expect(after.reviews).toHaveLength(0);
      expect(after.fieldNotes).toHaveLength(0);
      expect(after.freeWindowBlocks).toHaveLength(0);
      expect(after.classAttendance).toHaveLength(0);
    } finally {
      await testDb.delete();
    }
  });

  it("flushes pending outbox before pulling remote snapshot and clears outbox", async () => {
    const testDb = new MedFlowDatabase(`medflow_outbox_ok_${Math.random().toString(36).slice(2)}`);
    const storage = createMemoryStorage();
    const events: string[] = [];

    try {
      await seedIfEmpty(testDb, new Date("2026-08-10T08:00:00"));
      const userId = "user-123";
      enqueueSyncOutbox(
        userId,
        {
          type: "upsert_checklist",
          checklist: {
            id: "cls-1:2026-08-10",
            classId: "cls-1",
            dateKey: "2026-08-10",
            checkedItems: ["Jaleco branco"],
          },
        },
        storage,
      );
      expect(readSyncOutbox(storage)).toHaveLength(1);

      const remoteSnapshot = await readLocalSnapshot(testDb);
      await pullCloudToLocal(userId, testDb, {
        storage,
        outboxExecutor: async (_uid: string, op: SyncOutboxOperation) => {
          events.push(`flush:${op.type}`);
        },
        fetchRemoteSnapshot: async () => {
          events.push("fetchRemote");
          return remoteSnapshot;
        },
      });

      expect(events).toEqual(["flush:upsert_checklist", "fetchRemote"]);
      expect(readSyncOutbox(storage)).toHaveLength(0);
    } finally {
      clearSyncOutbox(storage);
      await testDb.delete();
    }
  });

  it("aborts replaceLocalSnapshot when flushing pending outbox fails so offline edits are preserved", async () => {
    const testDb = new MedFlowDatabase(`medflow_outbox_fail_${Math.random().toString(36).slice(2)}`);
    const storage = createMemoryStorage();

    try {
      await seedIfEmpty(testDb, new Date("2026-08-10T08:00:00"));
      const before = await readLocalSnapshot(testDb);
      expect(before.semesters.length).toBeGreaterThan(0);

      const userId = "user-456";
      enqueueSyncOutbox(
        userId,
        {
          type: "upsert_checklist",
          checklist: {
            id: "cls-1:2026-08-10",
            classId: "cls-1",
            dateKey: "2026-08-10",
            checkedItems: ["Jaleco branco"],
          },
        },
        storage,
      );

      let fetchedRemote = false;
      await expect(
        pullCloudToLocal(userId, testDb, {
          storage,
          outboxExecutor: async () => {
            throw new Error("Network offline");
          },
          fetchRemoteSnapshot: async () => {
            fetchedRemote = true;
            return EMPTY_SNAPSHOT;
          },
        }),
      ).rejects.toThrow("Network offline");

      expect(fetchedRemote).toBe(false);
      expect(readSyncOutbox(storage)).toHaveLength(1);
      const after = await readLocalSnapshot(testDb);
      expect(after.semesters).toHaveLength(before.semesters.length);
    } finally {
      clearSyncOutbox(storage);
      await testDb.delete();
    }
  });

  it("flushes upsert_free_window_blocks as a single batched outbox operation", async () => {
    const storage = createMemoryStorage();
    const userId = "user-batch-789";
    const flushedOps: SyncOutboxOperation[] = [];

    try {
      enqueueSyncOutbox(
        userId,
        {
          type: "upsert_free_window_blocks",
          blocks: [
            {
              id: "blk-batch-1",
              semesterId: "sem-1",
              dayOfWeek: 1,
              startTime: "08:00",
              endTime: "09:00",
              category: "study",
              title: "Bloco 1",
              recurrence: "once",
              dateKey: "2026-08-17",
              subjectId: "sub-1",
              studyFormat: "questions",
              examId: "ex-1",
              reviewId: null,
              subtypeLabel: "Véspera de prova",
              notes: "",
              completedDates: [],
              loggedMinutes: 0,
              focusLogs: {},
              createdAt: "2026-08-16T10:00:00.000Z",
            },
            {
              id: "blk-batch-2",
              semesterId: "sem-1",
              dayOfWeek: 2,
              startTime: "10:00",
              endTime: "11:00",
              category: "review",
              title: "Bloco 2",
              recurrence: "once",
              dateKey: "2026-08-18",
              subjectId: "sub-1",
              studyFormat: "summary",
              examId: "ex-1",
              reviewId: "rev-1",
              subtypeLabel: "Véspera de prova",
              notes: "",
              completedDates: [],
              loggedMinutes: 0,
              focusLogs: {},
              createdAt: "2026-08-16T10:00:00.000Z",
            },
          ],
        },
        storage,
      );

      expect(readSyncOutbox(storage)).toHaveLength(1);
      const count = await flushPendingOutbox(userId, {
        storage,
        executor: async (_uid, op) => {
          flushedOps.push(op);
        },
      });

      expect(count).toBe(1);
      expect(flushedOps).toHaveLength(1);
      expect(flushedOps[0]?.type).toBe("upsert_free_window_blocks");
      if (flushedOps[0]?.type === "upsert_free_window_blocks") {
        expect(flushedOps[0].blocks.map((b) => b.id)).toEqual(["blk-batch-1", "blk-batch-2"]);
      }
      expect(readSyncOutbox(storage)).toHaveLength(0);
    } finally {
      clearSyncOutbox(storage);
    }
  });

describe("field note row mapping", () => {
  const note = {
    id: "8a6f2c1e-1d2b-4c3d-9e8f-001122334455",
    semesterId: "",
    subjectId: null,
    locationId: null,
    title: "Dúvida",
    content: "",
    tags: ["pesquisar"],
    researchLater: true,
    createdAt: "2026-12-16T15:00:00.000Z",
    practiceDate: "2026-12-16",
    needsReview: true,
  };

  it("maps practice day and needs-review to snake_case columns", () => {
    expect(toFieldNoteRow(note, "user-1")).toMatchObject({
      practice_date: "2026-12-16",
      needs_review: true,
    });
  });

  it("reads rows without the new columns as null / false", () => {
    const row = { ...toFieldNoteRow(note, "user-1") } as Record<string, unknown>;
    delete row.practice_date;
    delete row.needs_review;
    expect(fromFieldNoteRow(row)).toMatchObject({ practiceDate: null, needsReview: false });
    expect(fromFieldNoteRow(toFieldNoteRow(note, "user-1"))).toEqual(note);
  });

  it("maps study topic examId to exam_id and remaps legacy exam ids to UUIDs", () => {
    const mapped = toTopicRow(
      {
        id: "t-1",
        semesterId: "sem-1",
        subjectId: "sub-1",
        examId: "ex-1",
        title: "Sepse",
        studiedAt: "2026-08-10",
      },
      "user-1",
    );
    expect(mapped.exam_id).toBe("ex-1");

    const remapped = remapLegacyIdsToUuids({
      ...EMPTY_SNAPSHOT,
      exams: [
        {
          id: "ex-1",
          semesterId: "sem-1",
          subjectId: "sub-1",
          title: "P1",
          examDate: "2026-08-25",
          examTime: "08:00",
          room: "Sala 1",
        },
      ],
      studyTopics: [
        {
          id: "top-1",
          semesterId: "sem-1",
          subjectId: "sub-1",
          examId: "ex-1",
          title: "Sepse",
          studiedAt: "2026-08-10",
        },
      ],
    });
    expect(remapped.studyTopics[0]?.examId).toBe(remapped.exams[0]?.id);
  });
});

});
