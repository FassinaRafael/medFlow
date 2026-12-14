import { describe, expect, it } from "vitest";
import { formatShortPtDate } from "../dateUtils";
import { buildDebriefNotes, buildQuickNote, parseDoubtLines } from "../debriefEngine";

const base = {
  dateKey: "2026-12-16",
  semesterId: "sem-1",
  subjectId: "sub-a",
  locationId: "loc-1",
  locationName: "CITHABS",
};

describe("parseDoubtLines", () => {
  it("drops blanks, bullets and numbering", () => {
    expect(parseDoubtLines("- dose de amoxicilina\n\n• sinal de Murphy\n2) escore de Wells\n  3. CURB-65  \n")).toEqual([
      "dose de amoxicilina",
      "sinal de Murphy",
      "escore de Wells",
      "CURB-65",
    ]);
  });
});

describe("buildDebriefNotes", () => {
  it("gives a one-character doubt a title that still saves", () => {
    const notes = buildDebriefNotes({ ...base, saw: "", did: "", research: "?\nK" });
    expect(notes.map((n) => n.title)).toEqual(["Dúvida: ?", "Dúvida: K"]);
    expect(notes.every((n) => n.title.length >= 2)).toBe(true);
  });

  it("builds one summary note and one note per doubt, tied to the practice", () => {
    const notes = buildDebriefNotes({
      ...base,
      saw: "Paciente com dispneia",
      did: "Ausculta pulmonar",
      research: "- critérios de Light\nCURB-65",
    });
    expect(notes).toHaveLength(3);
    expect(notes[0]).toEqual({
      semesterId: "sem-1",
      subjectId: "sub-a",
      locationId: "loc-1",
      title: `Prática de ${formatShortPtDate("2026-12-16")} · CITHABS`,
      content: "## O que eu vi\nPaciente com dispneia\n\n## O que eu fiz\nAusculta pulmonar",
      tags: ["pratica"],
      researchLater: false,
      practiceDate: "2026-12-16",
      needsReview: false,
    });
    expect(notes[1]).toMatchObject({
      title: "critérios de Light",
      content: "",
      tags: ["pesquisar"],
      researchLater: true,
      practiceDate: "2026-12-16",
      locationId: "loc-1",
    });
    expect(notes[2].title).toBe("CURB-65");
  });

  it("omits empty sections and the summary when only doubts were typed", () => {
    expect(buildDebriefNotes({ ...base, saw: "", did: "Sutura", research: "" })[0].content).toBe(
      "## O que eu fiz\nSutura",
    );
    const onlyDoubts = buildDebriefNotes({ ...base, saw: " ", did: "", research: "Wells" });
    expect(onlyDoubts.map((n) => n.title)).toEqual(["Wells"]);
  });

  it("returns nothing for an empty debrief", () => {
    expect(buildDebriefNotes({ ...base, saw: "", did: "\n", research: "  \n- " })).toEqual([]);
  });

  it("caps long doubt titles at 120 chars and keeps the full line as content", () => {
    const long = "a".repeat(150);
    const [note] = buildDebriefNotes({ ...base, saw: "", did: "", research: long });
    expect(note.title).toHaveLength(120);
    expect(note.title.endsWith("…")).toBe(true);
    expect(note.content).toBe(long);
  });

  it("leaves the location out of the title when there is none", () => {
    const [note] = buildDebriefNotes({ ...base, locationName: undefined, saw: "x", did: "", research: "" });
    expect(note.title).toBe(`Prática de ${formatShortPtDate("2026-12-16")}`);
  });
});

describe("buildQuickNote", () => {
  const ctx = { dateKey: "2026-12-16", semesterId: "sem-1", subjectId: null, locationId: null };

  it("saves a plain capture as needs-review", () => {
    expect(buildQuickNote("PA 180x110 na triagem\nrepetir em 1h", false, ctx)).toEqual({
      semesterId: "sem-1",
      subjectId: null,
      locationId: null,
      title: "PA 180x110 na triagem",
      content: "repetir em 1h",
      tags: [],
      researchLater: false,
      practiceDate: "2026-12-16",
      needsReview: true,
    });
  });

  it("sends a doubt to research instead of needs-review", () => {
    expect(buildQuickNote("dose de amoxicilina?", true, ctx)).toMatchObject({
      researchLater: true,
      needsReview: false,
      tags: ["pesquisar"],
    });
  });

  it("does not repeat a one-line capture in the body", () => {
    expect(buildQuickNote("Sinal de Blumberg positivo", false, ctx)?.content).toBe("");
  });

  it("uses a dated title for a too-short first line and ignores empty input", () => {
    expect(buildQuickNote("x\ny", false, ctx)?.content).toBe("x\ny");
    expect(buildQuickNote("x", false, ctx)?.title).toBe(`Nota rápida de ${formatShortPtDate("2026-12-16")}`);
    expect(buildQuickNote("   \n ", false, ctx)).toBeNull();
  });
});
