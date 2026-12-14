import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MedFlowDatabase } from "../../db/medflowDb";
import { exportBackupJson, restoreBackupSnapshot, seedIfEmpty } from "../../db/repository";
import { parseBackupJson, summarizeBackup } from "../backupImport";
import {
  EMPTY_SNAPSHOT,
  readLocalSnapshot,
  remapLegacyIdsToUuids,
  replaceLocalSnapshot,
} from "../cloudSync";

describe("backup import", () => {
  let source: MedFlowDatabase;
  let target: MedFlowDatabase;

  beforeEach(() => {
    const suffix = Math.random().toString(36).slice(2);
    source = new MedFlowDatabase(`medflow_backup_src_${suffix}`);
    target = new MedFlowDatabase(`medflow_backup_dst_${suffix}`);
  });

  afterEach(async () => {
    await source.delete();
    await target.delete();
  });

  it("round-trips an exported backup into another database", async () => {
    await seedIfEmpty(source, new Date("2026-08-10T09:00:00"));
    // Real user data already uses UUIDs; the demo seed still has legacy ids.
    await replaceLocalSnapshot(remapLegacyIdsToUuids(await readLocalSnapshot(source)), source);
    const raw = await exportBackupJson(source);

    const result = parseBackupJson(raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    await seedIfEmpty(target, new Date("2026-02-10T09:00:00"));
    await restoreBackupSnapshot(result.backup.snapshot, target);

    const restored = await readLocalSnapshot(target);
    const original = await readLocalSnapshot(source);
    const byId = <T extends { id: string }>(rows: T[]) =>
      [...rows].sort((a, b) => a.id.localeCompare(b.id));
    expect(byId(restored.semesters)).toEqual(byId(original.semesters));
    expect(byId(restored.classes)).toEqual(byId(original.classes));
    expect(byId(restored.exams)).toEqual(byId(original.exams));
    expect(byId(restored.reviews)).toEqual(byId(original.reviews));
    expect(byId(restored.freeWindowBlocks)).toEqual(byId(original.freeWindowBlocks));
  });

  it("rejects text that is not JSON", () => {
    expect(parseBackupJson("not json")).toEqual({
      ok: false,
      error: "O arquivo não é um JSON válido.",
    });
  });

  it("rejects JSON that is not a MedFlow backup", () => {
    const result = parseBackupJson(JSON.stringify({ hello: "world" }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/não parece ser um backup/);
  });

  it("asks to update the app for a newer backup version", () => {
    const result = parseBackupJson(
      JSON.stringify({ version: 2, exportedAt: "2027-01-01T00:00:00.000Z", data: EMPTY_SNAPSHOT }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/versão mais nova/);
  });

  it("rejects rows pointing to a missing semester", async () => {
    await seedIfEmpty(source, new Date("2026-08-10T09:00:00"));
    const parsed = JSON.parse(await exportBackupJson(source)) as {
      data: { semesters: unknown[] };
    };
    parsed.data.semesters = [];

    const result = parseBackupJson(JSON.stringify(parsed));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/Backup inconsistente/);
  });

  it("accepts backups without the optional newer tables", () => {
    const { classAttendance: _a, freeWindowBlocks: _b, ...older } = EMPTY_SNAPSHOT;
    const result = parseBackupJson(
      JSON.stringify({ version: 1, exportedAt: "2026-01-01T00:00:00.000Z", data: older }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.backup.snapshot.classAttendance).toEqual([]);
      expect(result.backup.snapshot.freeWindowBlocks).toEqual([]);
    }
  });
  it("defaults the practice day and needs-review flag of notes from older backups", async () => {
    await seedIfEmpty(source, new Date("2026-08-10T09:00:00"));
    await replaceLocalSnapshot(remapLegacyIdsToUuids(await readLocalSnapshot(source)), source);
    const parsedJson = JSON.parse(await exportBackupJson(source));
    for (const note of parsedJson.snapshot?.fieldNotes ?? parsedJson.fieldNotes ?? []) {
      delete note.practiceDate;
      delete note.needsReview;
    }
    const result = parseBackupJson(JSON.stringify(parsedJson));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.backup.snapshot.fieldNotes.length).toBeGreaterThan(0);
    for (const note of result.backup.snapshot.fieldNotes) {
      expect(note.practiceDate).toBeNull();
      expect(note.needsReview).toBe(false);
    }
  });

  it("defaults missing studyTopic.examId to null and rejects topics pointing to a missing exam", async () => {
    await seedIfEmpty(source, new Date("2026-08-10T09:00:00"));
    const snapshot = remapLegacyIdsToUuids(await readLocalSnapshot(source));
    const exam = snapshot.exams[0]!;
    const topic = {
      id: "11111111-1111-4111-8111-111111111111",
      semesterId: exam.semesterId,
      subjectId: exam.subjectId,
      examId: exam.id,
      title: "Tema com prova",
      studiedAt: "2026-08-10",
    };

    const withValid = parseBackupJson(
      JSON.stringify({
        version: 1,
        exportedAt: "2026-08-10T09:00:00.000Z",
        data: { ...snapshot, studyTopics: [...snapshot.studyTopics, topic] },
      }),
    );
    expect(withValid.ok).toBe(true);
    if (withValid.ok) {
      const parsedTopic = withValid.backup.snapshot.studyTopics.find((t) => t.id === topic.id);
      expect(parsedTopic?.examId).toBe(exam.id);
      // Older topics without examId in JSON default to null.
      expect(withValid.backup.snapshot.studyTopics[0]?.examId).toBeNull();
    }

    const withBroken = parseBackupJson(
      JSON.stringify({
        version: 1,
        exportedAt: "2026-08-10T09:00:00.000Z",
        data: {
          ...snapshot,
          studyTopics: [...snapshot.studyTopics, { ...topic, examId: "missing-exam-id" }],
        },
      }),
    );
    expect(withBroken.ok).toBe(false);
  });
});

describe("summarizeBackup", () => {
  it("lists only non-empty tables with pt-BR plurals", () => {
    expect(
      summarizeBackup({
        ...EMPTY_SNAPSHOT,
        semesters: [{} as never],
        classes: [{} as never, {} as never],
      }),
    ).toBe("1 período · 2 aulas");
  });

  it("says when the backup is empty", () => {
    expect(summarizeBackup(EMPTY_SNAPSHOT)).toBe("nenhum dado");
  });


});
