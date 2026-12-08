import { z } from "zod";
import type {
  ClassFrequency,
  ClassSession,
  ClassType,
  DayOfWeek,
  DetectedClassDraft,
  PracticeLocation,
  Semester,
  Subject,
} from "../types/domain";

const timeWithOptionalLeadingZero = /^([01]?\d|2[0-3]):[0-5]\d$/;

function padTime(raw: string): string | null {
  const trimmed = raw.trim();
  if (!timeWithOptionalLeadingZero.test(trimmed)) return null;
  const [h, m] = trimmed.split(":");
  return `${(h ?? "").padStart(2, "0")}:${m ?? "00"}`;
}

function stripMarkdownWrappers(raw: string): string {
  return raw.replace(/[*_`]+/g, "").trim();
}

function normalizeTimeToken(raw: string): string | null {
  const cleaned = stripMarkdownWrappers(raw).toLowerCase().replace(/\s+/g, "");
  // Accept 07:00, 7:00, 07h00, 7h30, 7h, 11h
  const colonOrHMatch = cleaned.match(/^(\d{1,2})(?::(\d{2})|h(\d{2})?)$/);
  if (!colonOrHMatch) return null;
  const hour = Number(colonOrHMatch[1]);
  const minute = Number(colonOrHMatch[2] ?? colonOrHMatch[3] ?? "00");
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function parseTimeRange(
  raw: string,
): { startTime: string; endTime: string } | null {
  const cleaned = stripMarkdownWrappers(raw);
  const match = cleaned.match(
    /(\d{1,2}(?::\d{2}|h(?:\d{2})?))\s*(?:[-–—]|às|as|ate|até|a)\s*(\d{1,2}(?::\d{2}|h(?:\d{2})?))/i,
  );
  if (!match) return null;
  const startTime = normalizeTimeToken(match[1]);
  const endTime = normalizeTimeToken(match[2]);
  if (!startTime || !endTime) return null;
  return { startTime, endTime };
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
  const clean = stripMarkdownWrappers(raw)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (clean.startsWith("seg") || clean === "1" || /^2[aª°]?$/.test(clean)) return 1;
  if (clean.startsWith("ter") || clean === "2" || /^3[aª°]?$/.test(clean)) return 2;
  if (clean.startsWith("qua") || clean === "3" || /^4[aª°]?$/.test(clean)) return 3;
  if (clean.startsWith("qui") || clean === "4" || /^5[aª°]?$/.test(clean)) return 4;
  if (clean.startsWith("sex") || clean === "5" || /^6[aª°]?$/.test(clean)) return 5;
  return null;
}

export function normalizeFrequency(raw: string): ClassFrequency {
  const clean = stripMarkdownWrappers(raw)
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
  const clean = stripMarkdownWrappers(raw)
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

export function buildScheduleAiRepairPrompt(subgroupFilter: string): string {
  const cleanGroup = subgroupFilter.trim() || "Subgrupo 3";
  return [
    "Por favor, reescreva a sua resposta anterior seguindo ESTRITAMENTE uma aula por linha, sem título, sem tabela markdown, sem numeração e sem comentários.",
    "Use exatamente este modelo separado por |:",
    "DIA | HH:MM-HH:MM | DISCIPLINA | TIPO | GRUPO | LOCAL | FREQUENCIA | PROFESSOR",
    `Exemplo: SEG | 07:00-11:00 | Cirurgia Geral | Prática | ${cleanGroup} | CME Aprígio | Semanal | Dr. Silva`,
  ].join("\n");
}

export function buildSampleScheduleExample(subgroupFilter: string): string {
  const cleanGroup = subgroupFilter.trim() || "Subgrupo 3";
  return [
    `SEG | 07:00-11:00 | Cirurgia Geral | Prática | ${cleanGroup} | CME Aprígio | Quinzenal A | Dr. Silva`,
    "QUA | 14:00-16:00 | Pediatria | Teórica | TODOS | Sala 204 | Semanal | Dra. Ana",
  ].join("\n");
}

export interface ScheduleParseResult {
  drafts: DetectedClassDraft[];
  totalValidBeforeFilter: number;
  filteredOutCount: number;
}

export function parseScheduleWithDiagnostics(
  input: string,
  subgroupFilter: string,
  options?: { ignoreSubgroupFilter?: boolean },
): ScheduleParseResult {
  const withoutFences = input
    .trim()
    .replace(/^```(?:json|text|txt|csv|markdown)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  if (!withoutFences) {
    return { drafts: [], totalValidBeforeFilter: 0, filteredOutCount: 0 };
  }

  const ignoreFilter = options?.ignoreSubgroupFilter ?? false;

  if (withoutFences.startsWith("[")) {
    let rawJson: unknown;
    try {
      rawJson = JSON.parse(withoutFences);
    } catch {
      throw new Error("JSON inválido. Verifique aspas, vírgulas e colchetes.");
    }
    const parsedJson = geminiResponseSchema.parse(rawJson);
    const allDrafts: DetectedClassDraft[] = parsedJson.map((item, idx) => ({
      tempId: `draft-json-${idx + 1}`,
      selected: true,
      dayOfWeek: item.dayOfWeek as DayOfWeek,
      startTime: padTime(item.startTime) ?? item.startTime,
      endTime: padTime(item.endTime) ?? item.endTime,
      subjectName: stripMarkdownWrappers(item.subjectName),
      classType: item.classType,
      groupLabel: stripMarkdownWrappers(item.groupLabel),
      locationName: stripMarkdownWrappers(item.locationName),
      frequency: item.frequency,
      professor: stripMarkdownWrappers(item.professor),
      roomOrObs: stripMarkdownWrappers(item.roomOrObs),
    }));

    const filtered = ignoreFilter
      ? allDrafts
      : allDrafts.filter((item) => matchesSubgroupFilter(item.groupLabel, subgroupFilter));
    return {
      drafts: filtered,
      totalValidBeforeFilter: allDrafts.length,
      filteredOutCount: allDrafts.length - filtered.length,
    };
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

  const allDrafts: DetectedClassDraft[] = [];

  lines.forEach((line, index) => {
    const parts = line.split(/[|;]/).map((p) => stripMarkdownWrappers(p));
    if (parts.length < 3) return;

    const day = normalizeDayOfWeek(parts[0]);
    const timeRange = parseTimeRange(parts[1]);
    if (!day || !timeRange) return;

    const subjectName = parts[2];
    if (!subjectName) return;
    const classType = normalizeClassType(parts[3] ?? "theory");
    const groupLabel = parts[4] || "TODOS";
    const locationName =
      parts[5] || (classType === "practice" ? "Local a definir" : "Sala de aula");
    const frequency = normalizeFrequency(parts[6] ?? "weekly");
    const professor = parts[7] ?? "";

    allDrafts.push({
      tempId: `draft-line-${index + 1}`,
      selected: true,
      dayOfWeek: day,
      startTime: timeRange.startTime,
      endTime: timeRange.endTime,
      subjectName,
      classType,
      groupLabel,
      locationName,
      frequency,
      professor,
      roomOrObs: locationName,
    });
  });

  const filtered = ignoreFilter
    ? allDrafts
    : allDrafts.filter((d) => matchesSubgroupFilter(d.groupLabel, subgroupFilter));

  return {
    drafts: filtered,
    totalValidBeforeFilter: allDrafts.length,
    filteredOutCount: allDrafts.length - filtered.length,
  };
}

export function parseScheduleFromTextOrJson(
  input: string,
  subgroupFilter: string,
): DetectedClassDraft[] {
  return parseScheduleWithDiagnostics(input, subgroupFilter).drafts;
}

const DAY_SHARE_CODE: Record<DayOfWeek, string> = {
  1: "SEG",
  2: "TER",
  3: "QUA",
  4: "QUI",
  5: "SEX",
};

const FREQ_SHARE_LABEL: Record<ClassFrequency, string> = {
  weekly: "Semanal",
  week_a: "Quinzenal A",
  week_b: "Quinzenal B",
};

export function formatScheduleForSharing(params: {
  semester: Semester;
  classes: ClassSession[];
  subjects: Subject[];
  locations: PracticeLocation[];
}): string {
  const { semester, classes, subjects, locations } = params;
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const locationMap = new Map(locations.map((l) => [l.id, l]));

  const sortedClasses = classes.slice().sort((a, b) => {
    if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek;
    return a.startTime.localeCompare(b.startTime);
  });

  const lines = [
    `# Grade ${semester.name} (${semester.code}) — MedFlow`,
    "# Copie esta mensagem e cole no MedFlow em: Importar Grade -> Recebi de um colega",
    `# Inclui aulas de TODOS e práticas de ${semester.subgroup} (outros subgrupos podem desmarcar ou editar na revisão)`,
  ];

  for (const cls of sortedClasses) {
    const subject = subjectMap.get(cls.subjectId);
    const location = cls.locationId ? locationMap.get(cls.locationId) : undefined;
    const isPractice = cls.classType === "practice";
    const dayCode = DAY_SHARE_CODE[cls.dayOfWeek];
    const subjectName = (subject?.name || "Disciplina").replace(/[|;\r\n]+/g, " ").trim();
    const classTypeLabel = isPractice ? "Prática" : "Teórica";
    const groupLabel = (cls.groupLabel || "TODOS").replace(/[|;\r\n]+/g, " ").trim();
    const locationLabel = (
      location?.name ||
      cls.roomOrObs ||
      (isPractice ? "Local a definir" : "Sala de aula")
    )
      .replace(/[|;\r\n]+/g, " ")
      .trim();
    const freqLabel = FREQ_SHARE_LABEL[cls.frequency];
    const professorLabel = (cls.professorOverride || subject?.professor || "A definir")
      .replace(/[|;\r\n]+/g, " ")
      .trim();

    lines.push(
      `${dayCode} | ${cls.startTime}-${cls.endTime} | ${subjectName} | ${classTypeLabel} | ${groupLabel} | ${locationLabel} | ${freqLabel} | ${professorLabel}`,
    );
  }

  return lines.join("\n");
}
