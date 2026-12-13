import { describe, expect, it } from "vitest";
import { toDateKey } from "../dateUtils";
import {
  computeWeeklyProgress,
  DAILY_FOCUS_GOAL_MINUTES,
  formatMinutesDelta,
  formatMinutesReadable,
  getBlockFocusMinutesByDate,
  getWeekDatesFromDateKey,
} from "../progressEngine";
import type { Exam, FreeWindowBlock, SpacedReview, StudyTopic, Subject } from "../../types/domain";

describe("progressEngine", () => {
  it("resolves Monday-to-Sunday dates for any week day", () => {
    // 2026-08-19 is Wednesday
    const week = getWeekDatesFromDateKey("2026-08-19");
    expect(week).toEqual([
      "2026-08-17",
      "2026-08-18",
      "2026-08-19",
      "2026-08-20",
      "2026-08-21",
      "2026-08-22",
      "2026-08-23",
    ]);
  });

  it("formats readable minutes and signed deltas cleanly", () => {
    expect(formatMinutesReadable(45)).toBe("45min");
    expect(formatMinutesReadable(120)).toBe("2h 00m");
    expect(formatMinutesReadable(150)).toBe("2h 30m");
    expect(formatMinutesDelta(90)).toBe("+1h30 vs anterior");
    expect(formatMinutesDelta(-30)).toBe("-30min vs anterior");
    expect(formatMinutesDelta(0)).toBe("Mesmo ritmo da anterior");
  });

  it("extracts per-date focus minutes with legacy fallback to createdAt dateKey", () => {
    const baseBlock: FreeWindowBlock = {
      id: "b1",
      semesterId: "s1",
      dayOfWeek: 1,
      startTime: "10:00",
      endTime: "11:00",
      category: "study",
      title: "Bloco A",
      recurrence: "once",
      dateKey: "2026-08-17",
      subjectId: "sub-1",
      studyFormat: "theory",
      examId: null,
      reviewId: null,
      subtypeLabel: "",
      notes: "",
      loggedMinutes: 90,
      focusLogs: { "2026-08-17": 60, "2026-08-18": 30 },
      completedDates: [],
      createdAt: "2026-08-17T10:00:00.000Z",
    };
    expect(getBlockFocusMinutesByDate(baseBlock)).toEqual({
      "2026-08-17": 60,
      "2026-08-18": 30,
    });

    const legacy: FreeWindowBlock = {
      ...baseBlock,
      id: "b2",
      dateKey: null,
      loggedMinutes: 45,
      focusLogs: undefined,
      createdAt: "2026-08-12T15:00:00.000Z",
    };
    expect(getBlockFocusMinutesByDate(legacy)).toEqual({
      "2026-08-12": 45,
    });

    const lateNightLocal = new Date(2026, 7, 16, 21, 30, 0);
    const lateLegacy: FreeWindowBlock = {
      ...legacy,
      id: "b3",
      createdAt: lateNightLocal.toISOString(),
    };
    expect(getBlockFocusMinutesByDate(lateLegacy)).toEqual({
      [toDateKey(lateNightLocal)]: 45,
    });
  });

  it("computes weekly progress, delta vs prior week, format breakdown, reviews on track, and exam readiness", () => {
    const subjects: Subject[] = [
      {
        id: "sub-1",
        semesterId: "s1",
        name: "Cirurgia Geral",
        professor: "Prof. Marcos",
        colorToken: "practice",
        targetTopicsCount: 4,
      },
    ];
    const topics: StudyTopic[] = [
      { id: "t1", semesterId: "s1", subjectId: "sub-1", title: "Trauma", studiedAt: "2026-08-15" },
      { id: "t2", semesterId: "s1", subjectId: "sub-1", title: "Abdome", studiedAt: "2026-08-16" },
    ];
    const exams: Exam[] = [
      { id: "ex-1", semesterId: "s1", subjectId: "sub-1", title: "P1", examDate: "2026-08-22", examTime: "08:00", room: "Sala 1" },
    ];
    const reviews: SpacedReview[] = [
      { id: "r1", semesterId: "s1", topicId: "t1", intervalDays: 1, dueDate: "2026-08-18", completedAt: "2026-08-18T12:00:00Z" },
      { id: "r2", semesterId: "s1", topicId: "t1", intervalDays: 7, dueDate: "2026-08-19", completedAt: null },
      { id: "r3", semesterId: "s1", topicId: "t1", intervalDays: 15, dueDate: "2026-08-25", completedAt: null },
    ];
    const blocks: FreeWindowBlock[] = [
      {
        id: "b1",
        semesterId: "s1",
        dayOfWeek: 1,
        startTime: "10:00",
        endTime: "12:00",
        category: "study",
        title: "Estudo",
        recurrence: "weekly",
        dateKey: null,
        subjectId: "sub-1",
        studyFormat: "theory",
        examId: null,
        reviewId: null,
        subtypeLabel: "",
        notes: "",
        loggedMinutes: 150,
        focusLogs: {
          "2026-08-10": 60, // prior week
          "2026-08-17": 90, // current week
        },
        completedDates: [],
        createdAt: "2026-08-10T10:00:00.000Z",
      },
      {
        id: "b2",
        semesterId: "s1",
        dayOfWeek: 3,
        startTime: "14:00",
        endTime: "15:00",
        category: "study",
        title: "Questoes",
        recurrence: "once",
        dateKey: "2026-08-19",
        subjectId: "sub-1",
        studyFormat: "questions",
        examId: null,
        reviewId: null,
        subtypeLabel: "",
        notes: "",
        loggedMinutes: 60,
        focusLogs: {
          "2026-08-19": 60, // current week
        },
        completedDates: [],
        createdAt: "2026-08-19T14:00:00.000Z",
      },
    ];

    const summary = computeWeeklyProgress({
      blocks,
      reviews,
      exams,
      topics,
      subjects,
      todayKey: "2026-08-19",
    });

    expect(summary.dailyGoalMinutes).toBe(DAILY_FOCUS_GOAL_MINUTES);
    expect(summary.totalWeekMinutes).toBe(150);
    expect(summary.previousWeekMinutes).toBe(60);
    expect(summary.deltaMinutes).toBe(90);
    expect(summary.dailyBars.find((d) => d.dateKey === "2026-08-19")?.isToday).toBe(true);
    expect(summary.dailyBars.find((d) => d.dateKey === "2026-08-17")?.minutes).toBe(90);
    expect(summary.formatBreakdown.find((f) => f.format === "theory")?.percent).toBe(60);
    expect(summary.formatBreakdown.find((f) => f.format === "questions")?.percent).toBe(40);
    expect(summary.reviewsOnTrack).toEqual({
      completedCount: 1,
      totalDueCount: 2,
      percent: 50,
    });
    expect(summary.examReadiness).toHaveLength(1);
    expect(summary.examReadiness[0]).toMatchObject({
      subjectName: "Cirurgia Geral",
      daysLeft: 3,
      urgencyVariant: "warning",
    });
    // Readiness comes from the topics' reviews, not from the subject's topic goal.
    expect(summary.examReadiness[0]?.readiness).toMatchObject({
      totalTopics: 2,
      readyTopics: 0,
      overdueTopics: 0,
      reviewsBeforeExam: 2,
      completedReviewsBeforeExam: 1,
    });

    const customGoal = computeWeeklyProgress({
      blocks,
      reviews,
      exams,
      topics,
      subjects,
      todayKey: "2026-08-19",
      dailyGoalMinutes: 90,
    });
    expect(customGoal.dailyGoalMinutes).toBe(90);
  });

  it("counts completed study/review blocks without focus timer and ignores non-study blocks", () => {
    const completedStudyBlock: FreeWindowBlock = {
      id: "b-completed",
      semesterId: "s1",
      dayOfWeek: 3,
      startTime: "14:00",
      endTime: "15:15", // 75m planned
      category: "study",
      title: "Revisão Trauma",
      recurrence: "once",
      dateKey: "2026-08-19",
      subjectId: "sub-1",
      studyFormat: "questions",
      examId: null,
      reviewId: null,
      subtypeLabel: "",
      notes: "",
      loggedMinutes: 0,
      focusLogs: {},
      completedDates: ["2026-08-19"],
      createdAt: "2026-08-18T10:00:00Z",
    };

    const partialTimerBlock: FreeWindowBlock = {
      ...completedStudyBlock,
      id: "b-partial-timer",
      startTime: "16:00",
      endTime: "17:00", // 60m planned
      studyFormat: "flashcards",
      loggedMinutes: 25,
      focusLogs: { "2026-08-19": 25 },
      completedDates: ["2026-08-19"],
    };

    const workoutBlock: FreeWindowBlock = {
      ...completedStudyBlock,
      id: "b-workout",
      category: "workout",
      studyFormat: null,
      title: "Academia",
    };

    expect(getBlockFocusMinutesByDate(completedStudyBlock)).toEqual({ "2026-08-19": 75 });
    expect(getBlockFocusMinutesByDate(partialTimerBlock)).toEqual({ "2026-08-19": 60 });
    expect(getBlockFocusMinutesByDate(workoutBlock)).toEqual({});

    const summary = computeWeeklyProgress({
      blocks: [completedStudyBlock, partialTimerBlock, workoutBlock],
      reviews: [],
      exams: [],
      topics: [],
      subjects: [],
      todayKey: "2026-08-19",
    });

    expect(summary.totalWeekMinutes).toBe(135);
    expect(summary.dailyBars.find((d) => d.dateKey === "2026-08-19")?.minutes).toBe(135);
    expect(summary.formatBreakdown.find((f) => f.format === "questions")?.minutes).toBe(75);
    expect(summary.formatBreakdown.find((f) => f.format === "flashcards")?.minutes).toBe(60);
  });
});
