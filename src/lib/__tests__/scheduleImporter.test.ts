import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { classInputSchema, detectedClassDraftSchema } from "../../types/domain";
import { formatErrorMessage } from "../errorUtils";
import { normalizeFrequency, parseScheduleFromTextOrJson } from "../scheduleImporter";

describe("scheduleImporter & domain validation", () => {
  it("pads single-digit hours like 8:00-12:00 to HH:mm", () => {
    const drafts = parseScheduleFromTextOrJson(
      "SEG | 8:00-12:00 | Clínica Médica | Prática | SUBGRUPO 3 | HUCAM | Semanal | Dr. Silva",
      "Subgrupo 3",
    );
    expect(drafts).toHaveLength(1);
    expect(drafts[0].startTime).toBe("08:00");
    expect(drafts[0].endTime).toBe("12:00");
  });

  it("normalizes Quinzenal B and Sem B variants to week_b", () => {
    expect(normalizeFrequency("Quinzenal B")).toBe("week_b");
    expect(normalizeFrequency("Sem B")).toBe("week_b");
    expect(normalizeFrequency("Sem. B")).toBe("week_b");
    expect(normalizeFrequency("Semana B")).toBe("week_b");
    expect(normalizeFrequency("Quinzenal")).toBe("week_a");
    expect(normalizeFrequency("Semanal")).toBe("weekly");

    const drafts = parseScheduleFromTextOrJson(
      "QUI | 08:00-12:00 | Urgência | Prática | SUBGRUPO 3 | UPA | Quinzenal B",
      "Subgrupo 3",
    );
    expect(drafts).toHaveLength(1);
    expect(drafts[0].frequency).toBe("week_b");
  });

  it("throws a Portuguese error when pasted JSON is malformed", () => {
    expect(() => parseScheduleFromTextOrJson("[{invalid json", "Subgrupo 3")).toThrow(
      "JSON inválido",
    );
  });

  it("rejects endTime <= startTime in detectedClassDraftSchema and classInputSchema", () => {
    const invalidDraft = {
      tempId: "d1",
      selected: true,
      dayOfWeek: 1,
      startTime: "14:00",
      endTime: "12:00",
      subjectName: "Pediatria",
      classType: "theory",
      groupLabel: "TODOS",
      locationName: "Sala 101",
      frequency: "weekly",
      professor: "",
      roomOrObs: "",
    };
    const draftRes = detectedClassDraftSchema.safeParse(invalidDraft);
    expect(draftRes.success).toBe(false);
    if (!draftRes.success) {
      expect(formatErrorMessage(draftRes.error)).toBe(
        "O horário final deve ser maior que o inicial.",
      );
    }

    const classRes = classInputSchema.safeParse({
      semesterId: "sem-1",
      subjectId: "sub-1",
      locationId: null,
      dayOfWeek: 1,
      startTime: "10:00",
      endTime: "10:00",
      classType: "theory",
      groupLabel: "TODOS",
      frequency: "weekly",
      roomOrObs: "Sala 101",
    });
    expect(classRes.success).toBe(false);
    if (!classRes.success) {
      expect(formatErrorMessage(classRes.error)).toBe(
        "O horário final deve ser maior que o inicial.",
      );
    }
  });

  it("formats ZodError and SyntaxError messages cleanly via formatErrorMessage", () => {
    const zodResult = detectedClassDraftSchema.safeParse({
      tempId: "d1",
      selected: true,
      dayOfWeek: 1,
      startTime: "08:00",
      endTime: "10:00",
      subjectName: "",
      classType: "theory",
      groupLabel: "TODOS",
      locationName: "",
      frequency: "weekly",
      professor: "",
      roomOrObs: "",
    });
    expect(zodResult.success).toBe(false);
    if (!zodResult.success) {
      expect(zodResult.error).toBeInstanceOf(ZodError);
      expect(formatErrorMessage(zodResult.error)).toBe("Informe o nome da disciplina.");
    }

    expect(formatErrorMessage(new SyntaxError("Unexpected token"))).toContain("JSON inválido");
  });
});
