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

function normalizeClassType(raw: string): ClassType {
  const clean = raw.trim().toLowerCase();
  if (clean.includes("prat") || clean === "practice") return "practice";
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

export function parseScheduleFromTextOrJson(
  input: string,
  subgroupFilter: string,
): DetectedClassDraft[] {
  const trimmed = input.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith("[")) {
    let rawJson: unknown;
    try {
      rawJson = JSON.parse(trimmed);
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
  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));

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
    const groupLabel = parts[4] ?? "TODOS";
    const locationName = parts[5] ?? (classType === "practice" ? "Local a definir" : "Sala de aula");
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

export function buildSampleExtractedClasses(subgroupFilter: string): DetectedClassDraft[] {
  const subgroupLabel = subgroupFilter.trim() || "Subgrupo 3";
  const shortSub = subgroupLabel.toUpperCase().replace("SUBGRUPO", "SUBGRUPO");

  const samples: DetectedClassDraft[] = [
    {
      tempId: "sample-1",
      selected: true,
      dayOfWeek: 1,
      startTime: "07:00",
      endTime: "11:00",
      subjectName: "Clínica Médica II",
      classType: "practice",
      groupLabel: `${shortSub}/4`,
      locationName: "HUCAM",
      frequency: "week_a",
      professor: "Dr. Rafael Nogueira",
      roomOrObs: "Enfermaria Clínica",
    },
    {
      tempId: "sample-2",
      selected: true,
      dayOfWeek: 1,
      startTime: "14:00",
      endTime: "16:00",
      subjectName: "Pediatria II",
      classType: "theory",
      groupLabel: "TODOS",
      locationName: "Sala de aula",
      frequency: "weekly",
      professor: "Dra. Camila Monteiro",
      roomOrObs: "Sala 204",
    },
    {
      tempId: "sample-3",
      selected: true,
      dayOfWeek: 2,
      startTime: "08:00",
      endTime: "12:00",
      subjectName: "Ginecologia e Obstetrícia",
      classType: "practice",
      groupLabel: shortSub,
      locationName: "Maternidade Santa Casa",
      frequency: "week_a",
      professor: "Dra. Beatriz Alencar",
      roomOrObs: "Pré-natal de alto risco",
    },
    {
      tempId: "sample-4",
      selected: true,
      dayOfWeek: 3,
      startTime: "13:30",
      endTime: "15:30",
      subjectName: "Saúde Mental",
      classType: "theory",
      groupLabel: "TODOS",
      locationName: "Sala de aula",
      frequency: "weekly",
      professor: "Dr. Henrique Vasconcelos",
      roomOrObs: "Sala 108",
    },
    {
      tempId: "sample-5",
      selected: true,
      dayOfWeek: 4,
      startTime: "08:00",
      endTime: "12:00",
      subjectName: "Urgência e Emergência II",
      classType: "practice",
      groupLabel: shortSub,
      locationName: "UPA Castelândia",
      frequency: "week_b",
      professor: "Dra. Deborah Dellabianca",
      roomOrObs: "Sala vermelha",
    },
    {
      tempId: "sample-6",
      selected: true,
      dayOfWeek: 5,
      startTime: "09:00",
      endTime: "11:00",
      subjectName: "Medicina Legal e Ética",
      classType: "theory",
      groupLabel: "TODOS",
      locationName: "Sala de aula",
      frequency: "weekly",
      professor: "Dr. Marcelo Couto",
      roomOrObs: "Auditório",
    },
  ];

  return samples.filter((s) => matchesSubgroupFilter(s.groupLabel, subgroupFilter));
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.includes(",") ? result.split(",")[1] ?? "" : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error("Falha ao ler o arquivo selecionado."));
    reader.readAsDataURL(file);
  });
}

export async function extractScheduleWithGemini(
  file: File,
  subgroupFilter: string,
  apiKey: string,
): Promise<DetectedClassDraft[]> {
  const base64Data = await fileToBase64(file);
  const mimeType = file.type || "image/png";

  const prompt = [
    "Extraia todas as aulas da grade horária universitária anexada.",
    `Filtre apenas aulas destinadas a TODOS/turma geral ou ao grupo "${subgroupFilter || "Subgrupo 3"}".`,
    "Retorne EXCLUSIVAMENTE um JSON array válido (sem markdown), onde cada item segue:",
    `{
      "dayOfWeek": 1..5 (1=Segunda, 5=Sexta),
      "startTime": "HH:mm",
      "endTime": "HH:mm",
      "subjectName": "string",
      "classType": "theory" | "practice",
      "groupLabel": "string",
      "locationName": "string",
      "frequency": "weekly" | "week_a" | "week_b",
      "professor": "string",
      "roomOrObs": "string"
    }`,
  ].join("\n");

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
    apiKey.trim(),
  )}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            { inline_data: { mime_type: mimeType, data: base64Data } },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Erro na API Gemini (${response.status}). Verifique sua chave.`);
  }

  const payload = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? "[]";
  const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
  const validated = geminiResponseSchema.parse(JSON.parse(cleaned));

  return validated.map((item, idx) => ({
    tempId: `gemini-${idx + 1}`,
    selected: true,
    dayOfWeek: item.dayOfWeek as DayOfWeek,
    startTime: item.startTime,
    endTime: item.endTime,
    subjectName: item.subjectName,
    classType: item.classType,
    groupLabel: item.groupLabel,
    locationName: item.locationName,
    frequency: item.frequency,
    professor: item.professor,
    roomOrObs: item.roomOrObs,
  }));
}
