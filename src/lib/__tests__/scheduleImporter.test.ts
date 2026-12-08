import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { classInputSchema, detectedClassDraftSchema } from "../../types/domain";
import { formatErrorMessage } from "../errorUtils";
import {
  buildSampleScheduleExample,
  buildScheduleAiPrompt,
  buildScheduleAiRepairPrompt,
  formatScheduleForSharing,
  normalizeClassType,
  normalizeFrequency,
  parseScheduleFromTextOrJson,
  parseScheduleWithDiagnostics,
} from "../scheduleImporter";
import type { ClassSession, PracticeLocation, Semester, Subject } from "../../types/domain";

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

  it("builds guided AI prompt with subgroup filter and strips markdown fences/bullets", () => {
    const prompt = buildScheduleAiPrompt("Subgrupo 4");
    expect(prompt).toContain("Subgrupo 4");
    expect(prompt).toContain("DIA | HH:MM-HH:MM | DISCIPLINA");

    const aiResponse = [
      "```text",
      "DIA | HH:MM-HH:MM | DISCIPLINA | TIPO | GRUPO | LOCAL | FREQUENCIA | PROFESSOR",
      "---|---",
      "- | SEG | 07:00-11:00 | Cirurgia Geral | Prática | SUBGRUPO 4 | CME Aprígio | Quinzenal A | Dr. Silva |",
      "2. QUA | 14:00-16:00 | Pediatria | Teórica | TODOS | Sala 204 | Semanal | Dra. Ana",
      "```",
    ].join("\n");

    const drafts = parseScheduleFromTextOrJson(aiResponse, "Subgrupo 4");
    expect(drafts).toHaveLength(2);
    expect(drafts[0].subjectName).toBe("Cirurgia Geral");
    expect(drafts[0].classType).toBe("practice");
    expect(drafts[0].frequency).toBe("week_a");
    expect(drafts[1].dayOfWeek).toBe(3);
    expect(drafts[1].subjectName).toBe("Pediatria");
    expect(drafts[1].classType).toBe("theory");
  });

  it("normalizes accented Prática and clinical synonyms to practice", () => {
    expect(normalizeClassType("Prática")).toBe("practice");
    expect(normalizeClassType("pratica")).toBe("practice");
    expect(normalizeClassType("Estágio Clínico")).toBe("practice");
    expect(normalizeClassType("Ambulatório")).toBe("practice");
    expect(normalizeClassType("Laboratório")).toBe("practice");
    expect(normalizeClassType("Teórica")).toBe("theory");
    expect(normalizeClassType("Aula expositiva")).toBe("theory");
  });

  it("parses flexible time ranges (às, h, em-dash) and markdown-wrapped days/ordinals", () => {
    const input = [
      "**SEG** | 07:00 às 11:00 | **Cirurgia Geral** | Prática | SUBGRUPO 3 | CME Aprígio | Semanal | Dr. Silva",
      "2ª | 7h-9h | Pediatria | Teórica | TODOS | Sala 101 | Semanal | Dra. Ana",
      "QUA | 13h30 — 15h30 | Ginecologia | Prática | Subgrupo 3 | Ambulatório | Quinzenal B | Dr. Carlos",
      "QUI | 8:00 a 10:00 | Clínica Médica | Teórica | TODOS | Auditório | Semanal | Dr. Pedro",
    ].join("\n");

    const drafts = parseScheduleFromTextOrJson(input, "Subgrupo 3");
    expect(drafts).toHaveLength(4);
    expect(drafts[0]).toMatchObject({
      dayOfWeek: 1,
      startTime: "07:00",
      endTime: "11:00",
      subjectName: "Cirurgia Geral",
    });
    expect(drafts[1]).toMatchObject({
      dayOfWeek: 1,
      startTime: "07:00",
      endTime: "09:00",
      subjectName: "Pediatria",
    });
    expect(drafts[2]).toMatchObject({
      dayOfWeek: 3,
      startTime: "13:30",
      endTime: "15:30",
      frequency: "week_b",
    });
    expect(drafts[3]).toMatchObject({
      dayOfWeek: 4,
      startTime: "08:00",
      endTime: "10:00",
    });
  });

  it("reports diagnostic counts when subgroup filter excludes valid lines and supports ignoreSubgroupFilter", () => {
    const input = [
      "SEG | 08:00-12:00 | Cirurgia | Prática | SUBGRUPO 1 | CME | Semanal | Dr. A",
      "TER | 14:00-18:00 | Pediatria | Prática | SUBGRUPO 2 | UBS | Semanal | Dra. B",
    ].join("\n");

    const filteredRes = parseScheduleWithDiagnostics(input, "Subgrupo 5");
    expect(filteredRes.drafts).toHaveLength(0);
    expect(filteredRes.totalValidBeforeFilter).toBe(2);
    expect(filteredRes.filteredOutCount).toBe(2);

    const unfilteredRes = parseScheduleWithDiagnostics(input, "Subgrupo 5", {
      ignoreSubgroupFilter: true,
    });
    expect(unfilteredRes.drafts).toHaveLength(2);
    expect(unfilteredRes.filteredOutCount).toBe(0);
  });

  it("builds repair prompt and valid example output for a subgroup", () => {
    const repair = buildScheduleAiRepairPrompt("Subgrupo 2");
    expect(repair).toContain("DIA | HH:MM-HH:MM");
    expect(repair).toContain("Subgrupo 2");

    const sample = buildSampleScheduleExample("Subgrupo 2");
    const parsed = parseScheduleFromTextOrJson(sample, "Subgrupo 2");
    expect(parsed).toHaveLength(2);
  });

  it("round-trips formatScheduleForSharing through parseScheduleWithDiagnostics ignoring # comments", () => {
    const semester: Semester = {
      id: "sem-1",
      name: "7º Período (2027/1)",
      shortName: "7º Período",
      code: "P7",
      subgroup: "Subgrupo 3",
      weekAStartDate: "2027-02-01",
      isActive: true,
      isArchived: false,
      createdAt: "2027-02-01T10:00:00.000Z",
    };
    const subjects: Subject[] = [
      {
        id: "sub-1",
        semesterId: "sem-1",
        name: "Clínica Médica",
        professor: "Dr. João",
        colorToken: "practice",
        targetTopicsCount: 10,
        maxAbsences: 10,
      },
    ];
    const locations: PracticeLocation[] = [
      {
        id: "loc-1",
        name: "HUCAM",
        address: "Av. Marechal Campos",
        mapsUrl: "",
        defaultChecklist: [],
      },
    ];
    const classes: ClassSession[] = [
      {
        id: "cls-1",
        semesterId: "sem-1",
        subjectId: "sub-1",
        locationId: "loc-1",
        dayOfWeek: 2,
        startTime: "08:00",
        endTime: "12:00",
        classType: "practice",
        groupLabel: "Subgrupo 3",
        frequency: "week_b",
        roomOrObs: "Enfermaria B",
      },
      {
        id: "cls-2",
        semesterId: "sem-1",
        subjectId: "sub-1",
        locationId: null,
        dayOfWeek: 1,
        startTime: "14:00",
        endTime: "16:00",
        classType: "theory",
        groupLabel: "TODOS",
        frequency: "weekly",
        roomOrObs: "Sala 102",
      },
    ];

    const sharedText = formatScheduleForSharing({
      semester,
      classes,
      subjects,
      locations,
    });
    expect(sharedText).toContain("# Grade 7º Período (2027/1) (P7)");
    expect(sharedText).toContain("Recebi de um colega");

    const parsed = parseScheduleWithDiagnostics(sharedText, "Subgrupo 1", {
      ignoreSubgroupFilter: true,
    });
    expect(parsed.drafts).toHaveLength(2);
    expect(parsed.drafts[0]).toMatchObject({
      dayOfWeek: 1,
      startTime: "14:00",
      endTime: "16:00",
      classType: "theory",
      frequency: "weekly",
      groupLabel: "TODOS",
    });
    expect(parsed.drafts[1]).toMatchObject({
      dayOfWeek: 2,
      startTime: "08:00",
      endTime: "12:00",
      classType: "practice",
      frequency: "week_b",
      locationName: "HUCAM",
      groupLabel: "Subgrupo 3",
    });
  });
});
