import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MedFlowDatabase } from "../../db/medflowDb";
import { exportBackupJson, seedIfEmpty } from "../../db/repository";
import { buildBackupFileName } from "../backupExport";

describe("buildBackupFileName", () => {
  it("uses the local calendar date", () => {
    expect(buildBackupFileName(new Date(2026, 11, 13, 23, 59))).toBe(
      "medflow-backup-2026-12-13.json",
    );
  });

  it("pads month and day", () => {
    expect(buildBackupFileName(new Date(2027, 0, 5, 0, 1))).toBe("medflow-backup-2027-01-05.json");
  });
});

describe("exportBackupJson", () => {
  let testDb: MedFlowDatabase;

  beforeEach(() => {
    testDb = new MedFlowDatabase(`medflow_backup_${Math.random().toString(36).slice(2)}`);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it("exports every local table with version metadata", async () => {
    await seedIfEmpty(testDb, new Date("2026-08-10T09:00:00"));

    const parsed = JSON.parse(await exportBackupJson(testDb)) as {
      version: number;
      exportedAt: string;
      data: Record<string, unknown[]>;
    };

    expect(parsed.version).toBe(1);
    expect(Number.isNaN(Date.parse(parsed.exportedAt))).toBe(false);
    expect(parsed.data.semesters.length).toBe(await testDb.semesters.count());
    expect(parsed.data.classes.length).toBe(await testDb.classes.count());
    expect(parsed.data.exams.length).toBe(await testDb.exams.count());
    expect(Array.isArray(parsed.data.reviews)).toBe(true);
    expect(Array.isArray(parsed.data.fieldNotes)).toBe(true);
  });
});
