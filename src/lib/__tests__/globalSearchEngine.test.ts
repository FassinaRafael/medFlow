import { describe, expect, it } from "vitest";
import { normalizeSearchText, searchWorkspace, type GlobalSearchInput } from "../globalSearchEngine";

const fixture: GlobalSearchInput = {
  todayKey: "2026-12-14",
  subjects: [
    {
      id: "sub-cir",
      semesterId: "sem-1",
      name: "Cirurgia Geral",
      professor: "Dr. Carlos Mendes",
      colorToken: "practice",
      targetTopicsCount: 10,
    },
    {
      id: "sub-car",
      semesterId: "sem-1",
      name: "Cardiologia",
      professor: "Dra. Beatriz Lima",
      colorToken: "theory",
      targetTopicsCount: 10,
    },
  ],
  locations: [
    {
      id: "loc-upa",
      name: "UPA Central",
      address: "Av. Brasil, 500",
      mapsUrl: "",
      defaultChecklist: ["Jaleco", "Estetoscópio"],
    },
  ],
  classes: [
    {
      id: "cls-1",
      semesterId: "sem-1",
      subjectId: "sub-cir",
      locationId: "loc-upa",
      dayOfWeek: 2,
      startTime: "07:00",
      endTime: "11:00",
      classType: "practice",
      groupLabel: "Subgrupo 3",
      frequency: "weekly",
      roomOrObs: "",
    },
  ],
  exams: [
    {
      id: "ex-1",
      semesterId: "sem-1",
      subjectId: "sub-car",
      title: "P1 Cardiologia",
      examDate: "2026-12-17",
      examTime: "08:00",
      room: "Auditório B",
    },
    {
      id: "ex-far",
      semesterId: "sem-1",
      subjectId: "sub-cir",
      title: "Prova Final Cirurgia",
      examDate: "2027-02-20",
      examTime: "08:00",
      room: "Sala 1",
    },
  ],
  topics: [
    {
      id: "top-1",
      semesterId: "sem-1",
      subjectId: "sub-cir",
      examId: "ex-far",
      title: "Abdome Agudo Perfurativo",
      studiedAt: "2026-12-10",
    },
  ],
  notes: [
    {
      id: "note-1",
      semesterId: "sem-1",
      subjectId: "sub-car",
      locationId: "loc-upa",
      title: "Dor torácica aguda",
      content: "ECG em até 10 minutos na admissão",
      tags: ["pesquisar", "emergencia"],
      researchLater: true,
      createdAt: "2026-12-13T10:00:00.000Z",
    },
    {
      id: "note-2",
      semesterId: "sem-1",
      subjectId: "sub-cir",
      locationId: null,
      title: "Sutura simples",
      content: "Fio nylon 4-0",
      tags: [],
      researchLater: false,
      createdAt: "2026-12-11T10:00:00.000Z",
    },
  ],
};

describe("globalSearchEngine", () => {
  it("normalizes accents and case for matching", () => {
    expect(normalizeSearchText("Dor Torácica Águda")).toBe("dor toracica aguda");
    const res = searchWorkspace(fixture, "toracica");
    expect(res[0]).toMatchObject({ kind: "note", entityId: "note-1" });
  });

  it("requires all whitespace tokens across title and metadata", () => {
    const res = searchWorkspace(fixture, "ecg upa");
    expect(res).toHaveLength(1);
    expect(res[0]?.entityId).toBe("note-1");
  });

  it("ranks title matches ahead of body/metadata matches", () => {
    const res = searchWorkspace(fixture, "cardiologia");
    expect(res[0]?.kind).toBe("subject");
    expect(res[1]?.kind).toBe("exam");
  });

  it("filters by category when requested", () => {
    const topicsOnly = searchWorkspace(fixture, "cirurgia", { filter: "topic" });
    expect(topicsOnly.map((r) => r.entityId)).toEqual(["top-1"]);
  });

  it("suggests upcoming exams and pending research notes when query is empty", () => {
    const suggestions = searchWorkspace(fixture, "   ");
    const ids = suggestions.map((s) => s.id);
    expect(ids).toContain("exam:ex-1");
    expect(ids).toContain("note:note-1");
    expect(ids).not.toContain("exam:ex-far");
  });
});
