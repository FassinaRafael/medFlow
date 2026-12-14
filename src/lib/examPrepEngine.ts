import {
  addDays,
  diffCalendarDays,
  getIsoWeekday,
  minutesToTime,
  parseDateKey,
  timeToMinutes,
  toDateKey,
} from "./dateUtils";
import {
  computeDesktopTimeGrid,
  computeWindowOccupancy,
  getBlocksForWindow,
} from "./freeWindowEngine";
import { computeWeekParity, getClassesForDay } from "./scheduleEngine";
import { selectTopicsForExam } from "./studyEngine";
import type {
  ClassSession,
  DayOfWeek,
  Exam,
  FreeWindowBlock,
  Semester,
  SpacedReview,
  StudyFormat,
  StudyTopic,
  Subject,
  WeekParity,
} from "../types/domain";

export const MONTH_NAMES_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
] as const;

const STUDY_FORMAT_LABELS: Record<StudyFormat, string> = {
  theory: "Teoria",
  questions: "Questões",
  summary: "Resumo",
  flashcards: "Flashcards",
};

export interface MonthCalendarDay {
  dateKey: string;
  dayNumber: number;
  dayOfWeek: number; // 1 (Mon) .. 7 (Sun)
  isCurrentMonth: boolean;
  isToday: boolean;
  weekParity: WeekParity;
  exams: Exam[];
  classes: ClassSession[];
  practiceClasses: ClassSession[];
  theoryClasses: ClassSession[];
  fortnightlyPractices: ClassSession[];
  reviews: SpacedReview[];
  plannedBlocks: FreeWindowBlock[];
}

export interface MonthCalendarWeek {
  mondayKey: string;
  weekParity: WeekParity;
  days: MonthCalendarDay[];
}

export interface MonthCalendarGrid {
  year: number;
  monthIndex: number;
  monthTitle: string;
  weeks: MonthCalendarWeek[];
}

export interface ExamPrepSuggestion {
  id: string;
  dayOfWeek: DayOfWeek;
  dateKey: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  remainingFreeMinutes: number;
  title: string;
  studyFormat: StudyFormat;
  formatLabel: string;
  subjectId: string;
  examId: string;
  reviewId: string | null;
}

export function buildMonthCalendarGrid(params: {
  year: number;
  monthIndex: number; // 0..11
  todayKey: string;
  semester: Semester | undefined;
  classes: ClassSession[];
  exams: Exam[];
  freeWindowBlocks: FreeWindowBlock[];
  reviews?: SpacedReview[];
}): MonthCalendarGrid {
  const {
    year,
    monthIndex,
    todayKey,
    semester,
    classes,
    exams,
    freeWindowBlocks,
    reviews = [],
  } = params;

  const firstOfMonth = new Date(year, monthIndex, 1, 12, 0, 0, 0);
  const firstIso = getIsoWeekday(firstOfMonth);
  const gridStartDate = new Date(firstOfMonth);
  gridStartDate.setDate(firstOfMonth.getDate() - (firstIso - 1));

  const lastOfMonth = new Date(year, monthIndex + 1, 0, 12, 0, 0, 0);
  const lastIso = getIsoWeekday(lastOfMonth);
  const gridEndDate = new Date(lastOfMonth);
  gridEndDate.setDate(lastOfMonth.getDate() + (7 - lastIso));

  const startKey = toDateKey(gridStartDate);
  const endKey = toDateKey(gridEndDate);
  const totalDays = diffCalendarDays(startKey, endKey) + 1;

  const examsByDate = new Map<string, Exam[]>();
  for (const exam of exams) {
    const list = examsByDate.get(exam.examDate) ?? [];
    list.push(exam);
    examsByDate.set(exam.examDate, list);
  }

  const reviewsByDate = new Map<string, SpacedReview[]>();
  for (const rev of reviews) {
    const list = reviewsByDate.get(rev.dueDate) ?? [];
    list.push(rev);
    reviewsByDate.set(rev.dueDate, list);
  }
  for (const list of reviewsByDate.values()) {
    list.sort((a, b) => {
      const aDone = a.completedAt !== null ? 1 : 0;
      const bDone = b.completedAt !== null ? 1 : 0;
      return aDone - bDone || a.intervalDays - b.intervalDays;
    });
  }

  const weeks: MonthCalendarWeek[] = [];

  for (let offset = 0; offset < totalDays; offset += 7) {
    const mondayKey = addDays(startKey, offset);
    const weekParity: WeekParity = semester
      ? computeWeekParity(mondayKey, semester.weekAStartDate)
      : "week_a";

    const days: MonthCalendarDay[] = [];
    for (let d = 0; d < 7; d += 1) {
      const dateKey = addDays(mondayKey, d);
      const parsed = parseDateKey(dateKey);
      const dayOfWeek = d + 1;

      const dayClasses =
        dayOfWeek <= 5 ? getClassesForDay(classes, dayOfWeek as DayOfWeek, weekParity) : [];
      const practiceClasses = dayClasses.filter((c) => c.classType === "practice");
      const theoryClasses = dayClasses.filter((c) => c.classType === "theory");
      const fortnightlyPractices = practiceClasses.filter((c) => c.frequency !== "weekly");

      const plannedBlocks =
        semester && dayOfWeek <= 5
          ? freeWindowBlocks.filter((b) => {
              if (b.semesterId !== semester.id) return false;
              if (b.dayOfWeek !== dayOfWeek) return false;
              if (b.recurrence === "weekly") return true;
              if (b.recurrence === "week_a") return weekParity === "week_a";
              if (b.recurrence === "week_b") return weekParity === "week_b";
              return b.dateKey === dateKey;
            })
          : [];

      days.push({
        dateKey,
        dayNumber: parsed.getDate(),
        dayOfWeek,
        isCurrentMonth: parsed.getMonth() === monthIndex && parsed.getFullYear() === year,
        isToday: dateKey === todayKey,
        weekParity,
        exams: examsByDate.get(dateKey) ?? [],
        classes: dayClasses,
        practiceClasses,
        theoryClasses,
        fortnightlyPractices,
        reviews: reviewsByDate.get(dateKey) ?? [],
        plannedBlocks,
      });
    }

    weeks.push({ mondayKey, weekParity, days });
  }

  const monthName = MONTH_NAMES_PT[monthIndex] ?? "Mês";
  return {
    year,
    monthIndex,
    monthTitle: `${monthName} ${year}`,
    weeks,
  };
}

interface CandidatePrepItem {
  title: string;
  studyFormat: StudyFormat;
  reviewId: string | null;
}

export function getDefaultPrepDateKey(examDate: string, todayKey: string): string {
  const daysUntil = diffCalendarDays(todayKey, examDate);
  if (daysUntil > 0) {
    const startScan = addDays(examDate, -1);
    const maxBack = Math.min(14, daysUntil - 1);
    for (let offset = 0; offset <= maxBack; offset += 1) {
      const candidate = addDays(startScan, -offset);
      if (getIsoWeekday(parseDateKey(candidate)) <= 5) {
        return candidate;
      }
    }
  }

  for (let offset = 0; offset <= 6; offset += 1) {
    const candidate = addDays(todayKey, offset);
    if (getIsoWeekday(parseDateKey(candidate)) <= 5 && candidate <= examDate) {
      return candidate;
    }
  }

  return todayKey;
}

export function generateExamPrepSuggestions(params: {
  exam: Exam;
  subject: Subject | undefined;
  semester: Semester | undefined;
  classes: ClassSession[];
  topics: StudyTopic[];
  reviews: SpacedReview[];
  existingBlocks: FreeWindowBlock[];
  todayKey: string;
  maxSuggestions?: number;
}): ExamPrepSuggestion[] {
  const {
    exam,
    subject,
    semester,
    classes,
    topics,
    reviews,
    existingBlocks,
    todayKey,
    maxSuggestions = 4,
  } = params;

  if (!semester) return [];

  const daysUntilExam = diffCalendarDays(todayKey, exam.examDate);
  if (daysUntilExam <= 0) {
    return [];
  }

  const scanEndKey = addDays(exam.examDate, -1);
  const lookbackStart = addDays(exam.examDate, -14);
  const scanStartKey = lookbackStart > todayKey ? lookbackStart : todayKey;
  const totalScanDays = Math.max(0, diffCalendarDays(scanStartKey, scanEndKey));

  const subjectTopics = selectTopicsForExam(exam, topics);
  const topicMap = new Map(subjectTopics.map((t) => [t.id, t]));

  const existingExamBlocks = existingBlocks.filter((b) => b.examId === exam.id);
  const remainingQuota = Math.max(0, maxSuggestions - existingExamBlocks.length);

  const scheduledReviewIds = new Set(
    existingBlocks.map((b) => b.reviewId).filter((id): id is string => Boolean(id)),
  );
  const scheduledExamTitles = new Set(
    existingExamBlocks.map((b) => b.title.trim().toLowerCase()),
  );

  const candidates: CandidatePrepItem[] = [];
  const usedTitles = new Set<string>(scheduledExamTitles);

  // 1. Prioritize pending spaced reviews for this subject
  const pendingSubjectReviews = reviews
    .filter(
      (r) =>
        r.completedAt === null &&
        topicMap.has(r.topicId) &&
        !scheduledReviewIds.has(r.id),
    )
    .slice()
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  for (const rev of pendingSubjectReviews) {
    const topic = topicMap.get(rev.topicId);
    if (!topic) continue;
    const key = topic.title.trim().toLowerCase();
    if (usedTitles.has(key)) continue;
    usedTitles.add(key);
    candidates.push({
      title: topic.title,
      studyFormat: "summary",
      reviewId: rev.id,
    });
  }

  // 2. Add studied topics for reinforcement via questions / flashcards
  const formatCycle: StudyFormat[] = ["questions", "flashcards", "summary"];
  subjectTopics.forEach((topic, idx) => {
    const key = topic.title.trim().toLowerCase();
    if (usedTitles.has(key)) return;
    usedTitles.add(key);
    candidates.push({
      title: topic.title,
      studyFormat: formatCycle[idx % formatCycle.length],
      reviewId: null,
    });
  });

  // 3. Fallback actionable items only while slots remain within the exam's prep quota
  const subjectName = subject?.name ?? "Disciplina";
  const fallbacks: CandidatePrepItem[] = [
    {
      title: `Revisão geral — ${subjectName}`,
      studyFormat: "theory",
      reviewId: null,
    },
    {
      title: `Questões de prova — ${subjectName}`,
      studyFormat: "questions",
      reviewId: null,
    },
    {
      title: `Flashcards — ${subjectName}`,
      studyFormat: "flashcards",
      reviewId: null,
    },
    {
      title: `Síntese de véspera — ${exam.title}`,
      studyFormat: "summary",
      reviewId: null,
    },
  ];
  for (const fb of fallbacks) {
    if (candidates.length >= remainingQuota) break;
    const key = fb.title.trim().toLowerCase();
    if (!usedTitles.has(key)) {
      usedTitles.add(key);
      candidates.push(fb);
    }
  }

  const virtualBlocks: FreeWindowBlock[] = [...existingBlocks];
  const suggestions: ExamPrepSuggestion[] = [];
  let candidateIdx = 0;

  for (
    let offset = 0;
    offset <= totalScanDays &&
    suggestions.length < maxSuggestions &&
    candidateIdx < candidates.length;
    offset += 1
  ) {
    const dateKey = addDays(scanEndKey, -offset);
    const isoDay = getIsoWeekday(parseDateKey(dateKey));
    if (isoDay > 5) continue;

    const dayOfWeek = isoDay as DayOfWeek;
    const weekParity = computeWeekParity(dateKey, semester.weekAStartDate);
    const dayGrid = computeDesktopTimeGrid(classes, weekParity).days[dayOfWeek];

    for (const slot of dayGrid.freeWindows) {
      if (suggestions.length >= maxSuggestions || candidateIdx >= candidates.length) break;

      const activeBlocks = getBlocksForWindow(virtualBlocks, {
        semesterId: semester.id,
        dayOfWeek,
        weekParity,
        dateKey,
        windowStart: slot.startTime,
        windowEnd: slot.endTime,
      });

      const occupancy = computeWindowOccupancy(slot.startTime, slot.endTime, activeBlocks);
      if (!occupancy.nextAvailableRange) continue;

      const rangeStartMin = timeToMinutes(occupancy.nextAvailableRange.startTime);
      const rangeEndMin = timeToMinutes(occupancy.nextAvailableRange.endTime);
      const rangeLen = rangeEndMin - rangeStartMin;
      if (rangeLen < 30) continue;

      // Pick 75m or 60m when plenty of room remains so user still sees free buffer
      const chosenDuration =
        rangeLen >= 105 ? 75 : rangeLen >= 75 ? 60 : Math.min(rangeLen, 60);
      const startTime = occupancy.nextAvailableRange.startTime;
      const endTime = minutesToTime(rangeStartMin + chosenDuration);
      const remainingFreeMinutes = Math.max(0, occupancy.freeMinutes - chosenDuration);

      const candidate = candidates[candidateIdx];
      if (!candidate) break;
      candidateIdx += 1;

      const suggestionId = `prep-${exam.id}-${dateKey}-${startTime}`;
      suggestions.push({
        id: suggestionId,
        dayOfWeek,
        dateKey,
        startTime,
        endTime,
        durationMinutes: chosenDuration,
        remainingFreeMinutes,
        title: candidate.title,
        studyFormat: candidate.studyFormat,
        formatLabel: STUDY_FORMAT_LABELS[candidate.studyFormat],
        subjectId: exam.subjectId,
        examId: exam.id,
        reviewId: candidate.reviewId,
      });

      virtualBlocks.push({
        id: suggestionId,
        semesterId: semester.id,
        dayOfWeek,
        startTime,
        endTime,
        category: candidate.reviewId ? "review" : "study",
        title: candidate.title,
        recurrence: "once",
        dateKey,
        subjectId: exam.subjectId,
        studyFormat: candidate.studyFormat,
        examId: exam.id,
        reviewId: candidate.reviewId,
        subtypeLabel: "",
        notes: "",
        completedDates: [],
        loggedMinutes: 0,
        focusLogs: {},
        createdAt: `${todayKey}T00:00:00.000Z`,
      });
    }
  }

  return suggestions.sort(
    (a, b) => a.dateKey.localeCompare(b.dateKey) || a.startTime.localeCompare(b.startTime),
  );
}

export function suggestNextFreeBlockForReview(params: {
  review: SpacedReview;
  topicTitle: string;
  subjectId: string;
  semester: Semester | undefined;
  classes: ClassSession[];
  existingBlocks: FreeWindowBlock[];
  todayKey: string;
  minStartTimeToday?: string;
  durationMinutes?: number;
}): Omit<FreeWindowBlock, "id" | "createdAt"> | null {
  const {
    review,
    topicTitle,
    subjectId,
    semester,
    classes,
    existingBlocks,
    todayKey,
    minStartTimeToday,
    durationMinutes = 45,
  } = params;

  if (!semester) return null;
  if (existingBlocks.some((b) => b.reviewId === review.id)) {
    return null;
  }

  const targetDuration = Math.max(30, Math.min(90, durationMinutes));
  const baseDateKey = review.dueDate > todayKey ? review.dueDate : todayKey;

  for (let offset = 0; offset <= 7; offset += 1) {
    const dateKey = addDays(baseDateKey, offset);
    const isoDay = getIsoWeekday(parseDateKey(dateKey));
    if (isoDay > 5) continue;

    const dayOfWeek = isoDay as DayOfWeek;
    const weekParity = computeWeekParity(dateKey, semester.weekAStartDate);
    const dayWindows =
      computeDesktopTimeGrid(classes, weekParity).days[dayOfWeek]?.freeWindows ?? [];

    for (const win of dayWindows) {
      const planned = getBlocksForWindow(existingBlocks, {
        semesterId: semester.id,
        dayOfWeek,
        weekParity,
        dateKey,
        windowStart: win.startTime,
        windowEnd: win.endTime,
      });

      const winStart = timeToMinutes(win.startTime);
      const winEnd = timeToMinutes(win.endTime);
      const occupied = planned
        .map((b) => ({
          start: Math.max(winStart, timeToMinutes(b.startTime)),
          end: Math.min(winEnd, timeToMinutes(b.endTime)),
        }))
        .filter((iv) => iv.end > iv.start)
        .sort((a, b) => a.start - b.start);

      let cursor = winStart;
      const freeGaps: Array<{ start: number; end: number }> = [];
      for (const iv of occupied) {
        if (iv.start > cursor) {
          freeGaps.push({ start: cursor, end: iv.start });
        }
        if (iv.end > cursor) {
          cursor = iv.end;
        }
      }
      if (cursor < winEnd) {
        freeGaps.push({ start: cursor, end: winEnd });
      }

      for (const gap of freeGaps) {
        let slotStart = gap.start;
        if (dateKey === todayKey && minStartTimeToday) {
          slotStart = Math.max(slotStart, timeToMinutes(minStartTimeToday));
        }

        if (gap.end - slotStart >= targetDuration) {
          return {
            semesterId: semester.id,
            dayOfWeek,
            startTime: minutesToTime(slotStart),
            endTime: minutesToTime(slotStart + targetDuration),
            category: "review",
            title: `Revisão D+${review.intervalDays}: ${topicTitle}`,
            recurrence: "once",
            dateKey,
            subjectId,
            studyFormat: "summary",
            examId: null,
            reviewId: review.id,
            subtypeLabel: `Revisão ${review.intervalDays}d`,
            notes: "",
            completedDates: [],
            loggedMinutes: 0,
            focusLogs: {},
          };
        }
      }
    }
  }

  return null;
}
