import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { buildInitialSeed } from "../../data/seedData";
import { MedFlowDatabase } from "../../db/medflowDb";
import { seedIfEmpty } from "../../db/repository";
import {
  EMPTY_SNAPSHOT,
  isUuid,
  readLocalSnapshot,
  remapLegacyIdsToUuids,
  replaceLocalSnapshot,
} from "../cloudSync";

describe("cloudSync", () => {
  it("remaps all legacy seed IDs to valid UUIDs while preserving foreign keys", () => {
    const seed = buildInitialSeed(new Date("2026-08-10T08:00:00"));
    const remapped = remapLegacyIdsToUuids({
      ...seed,
      checklistStates: [
        {
          id: "cls-sex-emergencia-pratica:2026-08-10",
          classId: "cls-sex-emergencia-pratica",
          dateKey: "2026-08-10",
          checkedItems: ["Jaleco branco"],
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
    } finally {
      await testDb.delete();
    }
  });
});
