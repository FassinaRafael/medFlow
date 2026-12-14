import { describe, expect, it } from "vitest";
import { formatShortPtDate } from "../dateUtils";
import {
  buildNotePayload,
  draftFromNote,
  isDraftUnchanged,
  parseTags,
  reconcileSubjectForSemester,
  resolveDraftTitle,
} from "../fieldNoteDraft";
import type { FieldNote, Subject } from "../../types/domain";

const subjects: Subject[] = [
  {
    id: "sub-a",
    semesterId: "sem-1",
    name: "Clínica Médica",
    professor: "",
    colorToken: "practice",
    targetTopicsCount: 0,
  },
];

const note: FieldNote = {
  id: "n1",
  semesterId: "sem-1",
  subjectId: "sub-a",
  locationId: "loc-1",
  title: "Dor torácica",
  content: "ECG normal",
  tags: ["conduta", "pesquisar"],
  researchLater: true,
  createdAt: "2026-12-08T15:00:00.000Z",
};

describe("parseTags", () => {
  it("normalizes, drops empties and strips #", () => {
    expect(parseTags("#Conduta, cirurgia ,", false)).toEqual(["conduta", "cirurgia"]);
  });

  it("adds or removes the pesquisar tag to match the flag", () => {
    expect(parseTags("conduta", true)).toEqual(["conduta", "pesquisar"]);
    expect(parseTags("pesquisar, x", false)).toEqual(["x"]);
    expect(parseTags("pesquisar", true)).toEqual(["pesquisar"]);
  });
});

describe("reconcileSubjectForSemester", () => {
  it("keeps a subject of the target semester and drops others", () => {
    expect(reconcileSubjectForSemester("sub-a", "sem-1", subjects)).toBe("sub-a");
    expect(reconcileSubjectForSemester("sub-a", "sem-2", subjects)).toBeNull();
    expect(reconcileSubjectForSemester(null, "sem-1", subjects)).toBeNull();
  });
});

describe("resolveDraftTitle", () => {
  it("uses the trimmed title when it has 2+ chars", () => {
    expect(resolveDraftTitle("  Dor torácica ", "", "2026-12-08")).toBe("Dor torácica");
  });

  it("falls back to a dated title when only content was typed", () => {
    expect(resolveDraftTitle("", "PA 180x110", "2026-12-08")).toBe(
      `Anotação de ${formatShortPtDate("2026-12-08")}`,
    );
  });

  it("returns null when there is nothing to save", () => {
    expect(resolveDraftTitle("a", "   ", "2026-12-08")).toBeNull();
    expect(resolveDraftTitle("", "", "2026-12-08")).toBeNull();
  });
});

describe("buildNotePayload / isDraftUnchanged", () => {
  it("round-trips a note without changes", () => {
    const payload = buildNotePayload(draftFromNote(note), note.title, subjects);
    expect(payload).toEqual({
      semesterId: "sem-1",
      subjectId: "sub-a",
      locationId: "loc-1",
      title: "Dor torácica",
      content: "ECG normal",
      tags: ["conduta", "pesquisar"],
      researchLater: true,
    });
    expect(isDraftUnchanged(note, payload)).toBe(true);
  });

  it("detects a tag change and maps empty ids to null", () => {
    const draft = { ...draftFromNote(note), tagsRaw: "conduta", researchLater: false, locationId: "" };
    const payload = buildNotePayload(draft, note.title, subjects);
    expect(payload.locationId).toBeNull();
    expect(payload.tags).toEqual(["conduta"]);
    expect(isDraftUnchanged(note, payload)).toBe(false);
  });

  it("drops the subject when the semester changes", () => {
    const draft = { ...draftFromNote(note), semesterId: "sem-2" };
    expect(buildNotePayload(draft, note.title, subjects).subjectId).toBeNull();
  });
});
