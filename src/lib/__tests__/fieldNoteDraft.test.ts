import { describe, expect, it } from "vitest";
import { formatShortPtDate } from "../dateUtils";
import {
  buildNotePayload,
  draftFromNote,
  isDraftUnchanged,
  mergeExternalNoteChange,
  parseTags,
  reconcileSubjectForSemester,
  resolveCommitTitle,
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
      practiceDate: null,
      needsReview: false,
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

describe("resolveCommitTitle", () => {
  const saved = { ...note, title: "Anotação de 07 Dez" };

  it("keeps the saved title when the typed one is too short (review finding 1 and 4)", () => {
    expect(resolveCommitTitle("", "mais texto", saved, "2026-12-07")).toBe("Anotação de 07 Dez");
    expect(resolveCommitTitle("a", "", saved, "2026-12-07")).toBe("Anotação de 07 Dez");
  });

  it("uses the typed title when valid", () => {
    expect(resolveCommitTitle(" Asma ", "", saved, "2026-12-07")).toBe("Asma");
  });

  it("follows resolveDraftTitle for drafts", () => {
    expect(resolveCommitTitle("", "x", null, "2026-12-07")).toBe(
      `Anotação de ${formatShortPtDate("2026-12-07")}`,
    );
    expect(resolveCommitTitle("", "", null, "2026-12-07")).toBeNull();
  });
});

describe("mergeExternalNoteChange", () => {
  const base = draftFromNote(note);

  it("adopts outside changes on fields the user did not touch", () => {
    const draft = { ...base, content: "ECG normal, troponina negativa" };
    const incoming = { ...note, researchLater: false, tags: ["conduta"] };
    expect(mergeExternalNoteChange(draft, base, incoming)).toEqual({
      ...draft,
      researchLater: false,
      tagsRaw: "conduta",
    });
  });

  it("keeps the user's edit when both sides changed the same field", () => {
    const draft = { ...base, title: "Dor torácica atípica" };
    const incoming = { ...note, title: "Outro título" };
    expect(mergeExternalNoteChange(draft, base, incoming).title).toBe("Dor torácica atípica");
  });

  it("is a full adoption when there are no local edits", () => {
    const incoming = { ...note, content: "novo", locationId: null };
    expect(mergeExternalNoteChange(base, base, incoming)).toEqual(draftFromNote(incoming));
  });
});

describe("practice day and needs-review in drafts", () => {
  it("carries the practice day and clears needs-review on save", () => {
    const quick = { ...note, practiceDate: "2026-12-16", needsReview: true };
    const draft = draftFromNote(quick);
    expect(draft.practiceDate).toBe("2026-12-16");
    const payload = buildNotePayload({ ...draft, practiceDate: "" }, quick.title, subjects);
    expect(payload.practiceDate).toBeNull();
    expect(payload.needsReview).toBe(false);
    expect(isDraftUnchanged(quick, buildNotePayload(draft, quick.title, subjects))).toBe(false);
  });

  it("treats a missing practice day as null", () => {
    expect(isDraftUnchanged(note, buildNotePayload(draftFromNote(note), note.title, subjects))).toBe(true);
  });
});
