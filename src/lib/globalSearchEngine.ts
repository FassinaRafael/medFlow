import { formatShortPtDate, getWeekdayMediumName } from "./dateUtils";
import { isNeedsReview, isResearchPending, noteDayKey } from "./practiceTabEngine";
import { getDaysUntilExam } from "./studyEngine";
import type {
  ClassSession,
  Exam,
  FieldNote,
  PracticeLocation,
  StudyTopic,
  Subject,
} from "../types/domain";

export type SearchResultKind = "note" | "topic" | "exam" | "subject" | "class" | "location";

export interface SearchResultItem {
  id: string;
  kind: SearchResultKind;
  entityId: string;
  title: string;
  subtitle: string;
  badge?: string;
  score: number;
}

export interface GlobalSearchInput {
  notes: ReadonlyArray<FieldNote>;
  topics: ReadonlyArray<StudyTopic>;
  exams: ReadonlyArray<Exam>;
  subjects: ReadonlyArray<Subject>;
  classes: ReadonlyArray<ClassSession>;
  locations: ReadonlyArray<PracticeLocation>;
  todayKey: string;
}

export interface SearchOptions {
  filter?: SearchResultKind | "all";
  limit?: number;
}

interface SearchCandidate {
  id: string;
  kind: SearchResultKind;
  entityId: string;
  title: string;
  subtitle: string;
  badge?: string;
  searchFields: string[];
  recencyKey?: string;
}

export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function buildCandidates(input: GlobalSearchInput): SearchCandidate[] {
  const subjectMap = new Map(input.subjects.map((s) => [s.id, s]));
  const locationMap = new Map(input.locations.map((l) => [l.id, l]));
  const examMap = new Map(input.exams.map((e) => [e.id, e]));
  const candidates: SearchCandidate[] = [];

  for (const note of input.notes) {
    const subjectName = note.subjectId ? subjectMap.get(note.subjectId)?.name : undefined;
    const locationName = note.locationId ? locationMap.get(note.locationId)?.name : undefined;
    const badge = isResearchPending(note)
      ? "#pesquisar"
      : isNeedsReview(note)
        ? "Para completar"
        : undefined;
    const subtitleParts = [
      "Anotação",
      subjectName,
      locationName,
      formatShortPtDate(noteDayKey(note)),
    ].filter(Boolean);
    candidates.push({
      id: `note:${note.id}`,
      kind: "note",
      entityId: note.id,
      title: note.title,
      subtitle: subtitleParts.join(" · "),
      badge,
      searchFields: [
        note.title,
        note.content,
        note.tags.join(" "),
        subjectName ?? "",
        locationName ?? "",
      ],
      recencyKey: note.createdAt,
    });
  }

  for (const topic of input.topics) {
    const subjectName = subjectMap.get(topic.subjectId)?.name ?? "Disciplina";
    const linkedExam = topic.examId ? examMap.get(topic.examId) : undefined;
    candidates.push({
      id: `topic:${topic.id}`,
      kind: "topic",
      entityId: topic.id,
      title: topic.title,
      subtitle: ["Tema", subjectName, formatShortPtDate(topic.studiedAt)].join(" · "),
      badge: linkedExam ? linkedExam.title : undefined,
      searchFields: [topic.title, subjectName, linkedExam?.title ?? ""],
      recencyKey: topic.studiedAt,
    });
  }

  for (const exam of input.exams) {
    const subjectName = subjectMap.get(exam.subjectId)?.name ?? "Disciplina";
    const daysLeft = getDaysUntilExam(exam.examDate, input.todayKey);
    const badge =
      daysLeft === 0
        ? "Hoje"
        : daysLeft === 1
          ? "Amanhã"
          : daysLeft > 1 && daysLeft <= 14
            ? `Em ${daysLeft} dias`
            : undefined;
    candidates.push({
      id: `exam:${exam.id}`,
      kind: "exam",
      entityId: exam.id,
      title: exam.title,
      subtitle: ["Prova", subjectName, `${formatShortPtDate(exam.examDate)} ${exam.examTime}`]
        .filter(Boolean)
        .join(" · "),
      badge,
      searchFields: [exam.title, subjectName, exam.room],
      recencyKey: exam.examDate,
    });
  }

  for (const subject of input.subjects) {
    candidates.push({
      id: `subject:${subject.id}`,
      kind: "subject",
      entityId: subject.id,
      title: subject.name,
      subtitle: ["Disciplina", subject.professor].filter(Boolean).join(" · "),
      searchFields: [subject.name, subject.professor],
    });
  }

  for (const cls of input.classes) {
    const subjectName = subjectMap.get(cls.subjectId)?.name ?? "Aula";
    const locationName = cls.locationId ? locationMap.get(cls.locationId)?.name : undefined;
    const typeLabel = cls.classType === "practice" ? "Prática" : "Teórica";
    const where = locationName || cls.roomOrObs;
    candidates.push({
      id: `class:${cls.id}`,
      kind: "class",
      entityId: cls.id,
      title: `${subjectName} · ${typeLabel}`,
      subtitle: [
        `${getWeekdayMediumName(cls.dayOfWeek)} ${cls.startTime}–${cls.endTime}`,
        where,
        cls.groupLabel,
      ]
        .filter(Boolean)
        .join(" · "),
      searchFields: [
        subjectName,
        typeLabel,
        where,
        cls.groupLabel,
        cls.professorOverride ?? "",
      ],
    });
  }

  for (const loc of input.locations) {
    candidates.push({
      id: `location:${loc.id}`,
      kind: "location",
      entityId: loc.id,
      title: loc.name,
      subtitle: loc.address ? `Local · ${loc.address}` : "Local de prática",
      searchFields: [loc.name, loc.address, loc.defaultChecklist.join(" ")],
    });
  }

  return candidates;
}

function emptyQuerySuggestions(
  input: GlobalSearchInput,
  filter: SearchResultKind | "all",
  limit: number,
): SearchResultItem[] {
  const candidates = buildCandidates(input).filter((c) => filter === "all" || c.kind === filter);
  const items: SearchResultItem[] = [];

  if (filter === "all") {
    const upcomingExamIds = new Set(
      input.exams
        .filter((e) => {
          const days = getDaysUntilExam(e.examDate, input.todayKey);
          return days >= 0 && days <= 14;
        })
        .sort((a, b) => a.examDate.localeCompare(b.examDate))
        .slice(0, 3)
        .map((e) => `exam:${e.id}`),
    );
    const pendingNoteIds = new Set(
      input.notes
        .filter((n) => isResearchPending(n) || isNeedsReview(n))
        .slice()
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 3)
        .map((n) => `note:${n.id}`),
    );

    for (const c of candidates) {
      if (upcomingExamIds.has(c.id)) {
        items.push({ id: c.id, kind: c.kind, entityId: c.entityId, title: c.title, subtitle: c.subtitle, badge: c.badge, score: 20 });
      } else if (pendingNoteIds.has(c.id)) {
        items.push({ id: c.id, kind: c.kind, entityId: c.entityId, title: c.title, subtitle: c.subtitle, badge: c.badge, score: 10 });
      }
    }
    if (items.length > 0) {
      return items.sort((a, b) => b.score - a.score).slice(0, Math.min(limit, 6));
    }
  }

  return candidates.slice(0, Math.min(limit, 6)).map((c) => ({
    id: c.id,
    kind: c.kind,
    entityId: c.entityId,
    title: c.title,
    subtitle: c.subtitle,
    badge: c.badge,
    score: 1,
  }));
}

export function searchWorkspace(
  input: GlobalSearchInput,
  query: string,
  options: SearchOptions = {},
): SearchResultItem[] {
  const filter = options.filter ?? "all";
  const limit = options.limit ?? 24;
  const normalizedQuery = normalizeSearchText(query);

  if (!normalizedQuery) {
    return emptyQuerySuggestions(input, filter, limit);
  }

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  const candidates = buildCandidates(input).filter((c) => filter === "all" || c.kind === filter);
  const results: SearchResultItem[] = [];

  for (const candidate of candidates) {
    const normalizedTitle = normalizeSearchText(candidate.title);
    const normalizedCombined = candidate.searchFields.map(normalizeSearchText).join(" ");

    if (!tokens.every((token) => normalizedCombined.includes(token))) {
      continue;
    }

    let score = 0;
    if (normalizedTitle === normalizedQuery) {
      score += 100;
    } else if (normalizedTitle.startsWith(normalizedQuery)) {
      score += 80;
    } else if (normalizedTitle.includes(normalizedQuery)) {
      score += 60;
    }

    for (const token of tokens) {
      if (normalizedTitle.startsWith(token)) score += 25;
      else if (normalizedTitle.includes(token)) score += 15;
      else score += 5;
    }

    if (candidate.badge === "#pesquisar" || candidate.badge === "Hoje" || candidate.badge === "Amanhã") {
      score += 3;
    }

    results.push({
      id: candidate.id,
      kind: candidate.kind,
      entityId: candidate.entityId,
      title: candidate.title,
      subtitle: candidate.subtitle,
      badge: candidate.badge,
      score,
    });
  }

  results.sort(
    (a, b) => b.score - a.score || a.title.localeCompare(b.title, "pt-BR"),
  );
  return results.slice(0, limit);
}
