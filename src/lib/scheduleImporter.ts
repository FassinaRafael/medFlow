import { z } from "zod";
import type {
  ClassFrequency,
  ClassType,
  DayOfWeek,
  DetectedClassDraft,
} from "../types/domain";

const timeWithOptionalLeadingZero = /^([01]?\d|2[0-3]):[0-5]\d$/;

function padTime(raw: string): string | null {
  const trimmed = raw.trim();
  if (!timeWithOptionalLeadingZero.test(trimmed)) return null;
  const [h, m] = trimmed.split(":");
  return `${(h ?? "").padStart(2, "0")}:${m ?? "00"}`;
}

const geminiClassItemSchema = z.object({
  dayOfWeek: z.number().int().min(1).max(5),
  startTime: z.string().regex(timeWithOptionalLeadingZero, "Horário inicial inválido."),
  endTime: z.string().regex(timeWithOptionalLeadingZero, "Horário final inválido."),
  subjectName: z.string().min(1, "Informe o nome da disciplina."),
  classType: z.enum(["theory", "practice"]),
  groupLabel: z.string().min(1, "Informe o grupo."),
  locationName: z.string().default("Sala de aula"),
  frequency: z.enum(["weekly", "week_a", "week_b"]).default("weekly"),
  professor: z.string().default(""),
  roomOrObs: z.string().default(""),
});

const geminiResponseSchema = z.array(geminiClassItemSchema);

function normalizeDayOfWeek(raw: string): DayOfWeek | null {
  const clean = raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (clean.startsWith("seg") || clean === "1") return 1;
  if (clean.startsWith("ter") || clean === "2") return 2;
  if (clean.startsWith("qua") || clean === "3") return 3;
  if (clean.startsWith("qui") || clean === "4") return 4;
  if (clean.startsWith("sex") || clean === "5") return 5;
  return null;
}

export function normalizeFrequency(raw: string): ClassFrequency {
  const clean = raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (
    clean === "week_b" ||
    clean === "b" ||
    /\bsem(?:ana|\.)?\s*b\b/.test(clean) ||
    /\bquinzenal\s*(?:[-–•/]\s*)?b\b/.test(clean) ||
    (clean.includes("quinzenal") && /\bb\b/.test(clean))
  ) {
    return "week_b";
  }
  if (
    clean === "week_a" ||
    clean === "a" ||
    clean.includes("quinzenal") ||
    /\bsem(?:ana|\.)?\s*a\b/.test(clean)
  ) {
    return "week_a";
  }
  return "weekly";
}

export function normalizeClassType(raw: string): ClassType {
  const clean = raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (
    clean.includes("prat") ||
    clean === "practice" ||
    clean.includes("estag") ||
    clean.includes("ambulator") ||
    clean.includes("lab")
  ) {
    return "practice";
  }
  return "theory";
}

export function matchesSubgroupFilter(groupLabel: string, subgroupFilter: string): boolean {
  const label = groupLabel.toUpperCase();
  const filter = subgroupFilter.trim().toUpperCase();
  if (!filter) return true;
  if (label.includes("TODOS")) return true;

  // Extract digits from subgroup filter (e.g. "Subgrupo 3" -> "3")
  const digitsMatch = filter.match(/\d+/);
  if (digitsMatch) {
    const token = digitsMatch[0];
    const tokenRegex = new RegExp(`(^|\\D)${token}(\\D|$)`);
    return tokenRegex.test(label);
  }
  return label.includes(filter);
}

export function buildScheduleAiPrompt(subgroupFilter: string): string {
  const cleanGroup = subgroupFilter.trim() || "Subgrupo 3";
  return [
    "Analise a imagem/PDF da minha grade horária de Medicina em anexo.",
    `Extraia APENAS as aulas destinadas a "TODOS" (turma inteira) e ao meu grupo ("${cleanGroup}"). Ignore aulas exclusivas de outros subgrupos.`,
    "Responda SOMENTE com uma aula por linha, neste formato exato separado por | (sem cabeçalho, sem numeração e sem texto extra):",
    "DIA | HH:MM-HH:MM | DISCIPLINA | TIPO | GRUPO | LOCAL | FREQUENCIA | PROFESSOR",
    "",
    "Regras para cada campo:",
    "- DIA: SEG, TER, QUA, QUI ou SEX",
    "- HORARIO: formato 24h com início e fim (ex.: 07:00-11:00)",
    "- TIPO: Teórica ou Prática",
    `- GRUPO: TODOS ou ${cleanGroup}`,
    "- LOCAL: nome do hospital, UBS, CME ou Sala de aula",
    "- FREQUENCIA: Semanal, Quinzenal A ou Quinzenal B (se for quinzenal sem indicar A/B, use Quinzenal A)",
    "- PROFESSOR: nome do professor(a) ou A definir",
    "",
    "Exemplo de saída esperada:",
    `SEG | 07:00-11:00 | Cirurgia Geral | Prática | ${cleanGroup} | CME Aprígio | Quinzenal A | Dr. Silva`,
    "QUA | 14:00-16:00 | Pediatria | Teórica | TODOS | Sala 204 | Semanal | Dra. Ana",
  ].join("\n");
}

export function parseScheduleFromTextOrJson(
  input: string,
  subgroupFilter: string,
): DetectedClassDraft[] {
  const withoutFences = input
    .trim()
    .replace(/^```(?:json|text|txt|csv|markdown)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  if (!withoutFences) return [];

  if (withoutFences.startsWith("[")) {
    let rawJson: unknown;
    try {
      rawJson = JSON.parse(withoutFences);
    } catch {
      throw new Error("JSON inválido. Verifique aspas, vírgulas e colchetes.");
    }
    const parsedJson = geminiResponseSchema.parse(rawJson);
    return parsedJson
      .filter((item) => matchesSubgroupFilter(item.groupLabel, subgroupFilter))
      .map((item, idx) => ({
        tempId: `draft-json-${idx + 1}`,
        selected: true,
        dayOfWeek: item.dayOfWeek as DayOfWeek,
        startTime: padTime(item.startTime) ?? item.startTime,
        endTime: padTime(item.endTime) ?? item.endTime,
        subjectName: item.subjectName,
        classType: item.classType,
        groupLabel: item.groupLabel,
        locationName: item.locationName,
        frequency: item.frequency,
        professor: item.professor,
        roomOrObs: item.roomOrObs,
      }));
  }

  // Line-based parser: "SEG | 07:00-11:00 | Cirurgia Geral | Prática | SUBGRUPO 3/4 | CME Aprígio | Quinzenal | Prof. X"
  const lines = withoutFences
    .split(/\r?\n/)
    .map((line) =>
      line
        .trim()
        .replace(/^(?:[-*•]+|\d+[.)])\s+/, "")
        .replace(/^\|+/, "")
        .replace(/\|+$/, "")
        .trim(),
    )
    .filter((line) => line.length > 0 && !line.startsWith("#") && !/^[\s|:-]+$/.test(line));

  const drafts: DetectedClassDraft[] = [];

  lines.forEach((line, index) => {
    const parts = line.split(/[|;]/).map((p) => p.trim());
    if (parts.length < 3) return;

    const day = normalizeDayOfWeek(parts[0]);
    const timeMatch = parts[1].match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
    if (!day || !timeMatch) return;

    const startTime = padTime(timeMatch[1]);
    const endTime = padTime(timeMatch[2]);
    if (!startTime || !endTime) return;

    const subjectName = parts[2];
    const classType = normalizeClassType(parts[3] ?? "theory");
    const groupLabel = parts[4] || "TODOS";
    const locationName = parts[5] || (classType === "practice" ? "Local a definir" : "Sala de aula");
    const frequency = normalizeFrequency(parts[6] ?? "weekly");
    const professor = parts[7] ?? "";

    if (!matchesSubgroupFilter(groupLabel, subgroupFilter)) return;

    drafts.push({
      tempId: `draft-line-${index + 1}`,
      selected: true,
      dayOfWeek: day,
      startTime,
      endTime,
      subjectName,
      classType,
      groupLabel,
      locationName,
      frequency,
      professor,
      roomOrObs: locationName,
    });
  });

  return drafts;
}
