import { describe, expect, it } from "vitest";
import { applyNoteTemplate, insertNoteTemplate, NOTE_TEMPLATES } from "../noteTemplates";

const soap = NOTE_TEMPLATES.find((t) => t.id === "soap")!;

describe("applyNoteTemplate", () => {
  it("fills empty or whitespace-only content with the template", () => {
    expect(applyNoteTemplate("", soap)).toBe(soap.body);
    expect(applyNoteTemplate("  \n", soap)).toBe(soap.body);
  });

  it("appends after existing text with a blank line", () => {
    expect(applyNoteTemplate("Paciente estável.\n", soap)).toBe(`Paciente estável.\n\n${soap.body}`);
  });

  it("does not duplicate a template that is already present", () => {
    const once = applyNoteTemplate("Nota", soap);
    expect(applyNoteTemplate(once, soap)).toBe(once);
  });

  it("has unique ids and non-empty bodies", () => {
    expect(new Set(NOTE_TEMPLATES.map((t) => t.id)).size).toBe(NOTE_TEMPLATES.length);
    expect(NOTE_TEMPLATES.every((t) => t.body.trim().length > 0)).toBe(true);
  });

  it("places the caret right after the first label, ready to type", () => {
    const empty = insertNoteTemplate("", soap);
    expect(empty.content.slice(0, empty.caret)).toBe("S (Subjetivo): ");

    const appended = insertNoteTemplate("Nota", soap);
    expect(appended.content.slice(0, appended.caret)).toBe("Nota\n\nS (Subjetivo): ");
  });

  it("points the caret at the existing template after a save trimmed it", () => {
    const saved = applyNoteTemplate("Nota", soap).trim();
    const again = insertNoteTemplate(saved, soap);
    expect(again.content).toBe(saved);
    expect(saved.slice(0, again.caret)).toBe("Nota\n\nS (Subjetivo): ");
  });
});
