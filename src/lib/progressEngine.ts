import { addDays, getIsoWeekday, parseDateKey, timeToMinutes, toDateKey } from "./dateUtils";
import {
  getDaysUntilExam,
  getExamUrgencyVariant,
  isoTimestampToLocalDateKey,
  sortUpcomingExams,
} from "./studyEngine";
import type {
  Exam,
  FreeWindowBlock,
  SpacedReview,
  StudyFormat,
  StudyTopic,
  Subject,
} from "../types/domain";

export const DAILY_FOCUS_GOAL_MINUTES = 60;
export const DAILY_FOCUS_GOAL_PRESETS = [45, 60, 90, 120] as const;

const WEEKDAY_LABELS_SHORT = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"] as const;

const STUDY_FORMAT_LABELS: Record<StudyFormat, string> = {
  theory: "Teoria",
  questions: "Questões",
  summary: "Resumo",
  flashcards: "Flashcards",
};

export interface DailyFocusBar {
  dayLabel: string;
  dateKey: string;
  minutes: number;
  isToday: boolean;
}

export interface FormatDistributionItem {
  format: StudyFormat;
  label: string;
  minutes: number;
  percent: number;
}

export interface ExamReadinessItem {
  exam: Exam;
  subjectName: string;
  daysLeft: number;
  studiedCount: number;
  targetCount: number;
  percent: number;
  urgencyVariant: "warning" | "theory" | "primary";
}

export interface WeeklyProgressSummary {
  totalWeekMinutes: number;
  previousWeekMinutes: number;
  deltaMinutes: number;
  dailyGoalMinutes: number;
  dailyBars: DailyFocusBar[];
  formatBreakdown: FormatDistributionItem[];
  reviewsOnTrack: {
    completedCount: number;
    totalDueCount: number;
    percent: number;
  };
  examReadiness: ExamReadinessItem[];
}

export function getWeekDatesFromDateKey(dateKey: string): string[] {
  const date = parseDateKey(dateKey);
  const isoDay = getIsoWeekday(date); // 1 (Mon) .. 7 (Sun)
  date.setDate(date.getDate() - (isoDay - 1));
  const mondayKey = toDateKey(date);
  return Array.from({ length: 7 }, (_, idx) => addDays(mondayKey, idx));
}

function isStudyProgressBlock(block: FreeWindowBlock): boolean {
  return (
    block.category === "study" ||
    block.category === "review" ||
    block.studyFormat !== null
  );
}

export function getBlockFocusMinutesByDate(block: FreeWindowBlock): Record<string, number> {
  const perDate: Record<string, number> = {};
  const logs = block.focusLogs ?? {};
  const validEntries = Object.entries(logs).filter(
    ([, mins]) => typeof mins === "number" && Number.isFinite(mins) && mins > 0,
  );

  if (validEntries.length > 0) {
    for (const [k, v] of validEntries) {
      perDate[k] = Math.round(v);
    }
  } else if (block.loggedMinutes > 0) {
    // Fallback for blocks created before per-date focusLogs were tracked
    const fallbackDate =
      block.dateKey ||
      block.completedDates?.[block.completedDates.length - 1] ||
      isoTimestampToLocalDateKey(block.createdAt);
    if (fallbackDate) {
      perDate[fallbackDate] = block.loggedMinutes;
    }
  }

  // Count completed study/review blocks by their planned duration without double-counting
  if (isStudyProgressBlock(block) && block.completedDates.length > 0) {
    const plannedMinutes = Math.max(
      0,
      timeToMinutes(block.endTime) - timeToMinutes(block.startTime),
    );
    if (plannedMinutes > 0) {
      for (const completedDate of block.completedDates) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(completedDate)) continue;
        perDate[completedDate] = Math.max(perDate[completedDate] ?? 0, plannedMinutes);
      }
    }
  }

  return perDate;
}

export function formatMinutesReadable(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours > 0 && mins > 0) {
    return `${hours}h ${String(mins).padStart(2, "0")}m`;
  }
  if (hours > 0) {
    return `${hours}h 00m`;
  }
  return `${mins}min`;
}

export function formatMinutesDelta(deltaMinutes: number): string {
  const rounded = Math.round(deltaMinutes);
  if (rounded === 0) return "Mesmo ritmo da anterior";
  const sign = rounded > 0 ? "+" : "-";
  const abs = Math.abs(rounded);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  if (hours > 0 && mins > 0) {
    return `${sign}${hours}h${String(mins).padStart(2, "0")} vs anterior`;
  }
  if (hours > 0) {
    return `${sign}${hours}h vs anterior`;
  }
  return `${sign}${mins}min vs anterior`;
}

export function computeWeeklyProgress(params: {
  blocks: FreeWindowBlock[];
  reviews: SpacedReview[];
  exams: Exam[];
  topics: StudyTopic[];
  subjects: Subject[];
  todayKey: string;
  dailyGoalMinutes?: number;
}): WeeklyProgressSummary {
  const {
    blocks,
    reviews,
    exams,
    topics,
    subjects,
    todayKey,
    dailyGoalMinutes: rawDailyGoalMinutes,
  } = params;
  const resolvedDailyGoal = Math.max(
    15,
    Math.min(480, Math.round(rawDailyGoalMinutes ?? DAILY_FOCUS_GOAL_MINUTES)),
  );

  const weekDates = getWeekDatesFromDateKey(todayKey);
  const weekSet = new Set(weekDates);
  const prevMonday = addDays(weekDates[0], -7);
  const prevWeekSet = new Set(
    Array.from({ length: 7 }, (_, idx) => addDays(prevMonday, idx)),
  );

  const minutesByDate = new Map<string, number>();
  const formatMinutes: Record<StudyFormat, number> = {
    theory: 0,
    questions: 0,
    summary: 0,
    flashcards: 0,
  };

  let previousWeekMinutes = 0;

  for (const block of blocks) {
    const perDate = getBlockFocusMinutesByDate(block);
    const resolvedFormat: StudyFormat | null =
      block.studyFormat ??
      (block.category === "review"
        ? "summary"
        : block.category === "study"
          ? "theory"
          : null);

    for (const [dateKey, mins] of Object.entries(perDate)) {
      if (weekSet.has(dateKey)) {
        minutesByDate.set(dateKey, (minutesByDate.get(dateKey) ?? 0) + mins);
        if (resolvedFormat) {
          formatMinutes[resolvedFormat] += mins;
        }
      } else if (prevWeekSet.has(dateKey)) {
        previousWeekMinutes += mins;
      }
    }
  }

  const dailyBars: DailyFocusBar[] = weekDates.map((dateKey, idx) => ({
    dayLabel: WEEKDAY_LABELS_SHORT[idx],
    dateKey,
    minutes: minutesByDate.get(dateKey) ?? 0,
    isToday: dateKey === todayKey,
  }));

  const totalWeekMinutes = dailyBars.reduce((acc, bar) => acc + bar.minutes, 0);
  const deltaMinutes = totalWeekMinutes - previousWeekMinutes;

  const totalFormatMinutes =
    formatMinutes.theory +
    formatMinutes.questions +
    formatMinutes.summary +
    formatMinutes.flashcards;

  const orderedFormats: StudyFormat[] = ["theory", "questions", "summary", "flashcards"];
  const formatBreakdown: FormatDistributionItem[] = orderedFormats.map((format) => {
    const minutes = formatMinutes[format];
    const percent =
      totalFormatMinutes > 0 ? Math.round((minutes / totalFormatMinutes) * 100) : 0;
    return {
      format,
      label: STUDY_FORMAT_LABELS[format],
      minutes,
      percent,
    };
  });

  // Reviews due this week + any older still-pending overdue reviews
  const relevantReviews = reviews.filter(
    (r) =>
      (r.dueDate >= weekDates[0] && r.dueDate <= weekDates[6]) ||
      (r.dueDate < weekDates[0] && r.completedAt === null),
  );
  const completedCount = relevantReviews.filter((r) => r.completedAt !== null).length;
  const totalDueCount = relevantReviews.length;
  const reviewsPercent =
    totalDueCount > 0 ? Math.round((completedCount / totalDueCount) * 100) : 100;

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const topicCountsBySubject = new Map<string, number>();
  for (const topic of topics) {
    topicCountsBySubject.set(topic.subjectId, (topicCountsBySubject.get(topic.subjectId) ?? 0) + 1);
  }

  const upcomingExams = sortUpcomingExams(exams, todayKey);
  const examReadiness: ExamReadinessItem[] = upcomingExams.map((exam) => {
    const subject = subjectMap.get(exam.subjectId);
    const studiedCount = topicCountsBySubject.get(exam.subjectId) ?? 0;
    const targetCount = Math.max(1, subject?.targetTopicsCount ?? 10);
    const percent = Math.min(100, Math.round((studiedCount / targetCount) * 100));
    const daysLeft = getDaysUntilExam(exam.examDate, todayKey);
    return {
      exam,
      subjectName: subject?.name ?? "Disciplina",
      daysLeft,
      studiedCount,
      targetCount,
      percent,
      urgencyVariant: getExamUrgencyVariant(daysLeft),
    };
  });

  return {
    totalWeekMinutes,
    previousWeekMinutes,
    deltaMinutes,
    dailyGoalMinutes: resolvedDailyGoal,
    dailyBars,
    formatBreakdown,
    reviewsOnTrack: {
      completedCount,
      totalDueCount,
      percent: reviewsPercent,
    },
    examReadiness,
  };
}
