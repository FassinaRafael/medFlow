import { describe, expect, it } from "vitest";
import {
  buildMonthCalendarGrid,
  generateExamPrepSuggestions,
  getDefaultPrepDateKey,
  suggestNextFreeBlockForReview,
} from "../examPrepEngine";
import type {
  ClassSession,
  Exam,
  FreeWindowBlock,
  Semester,
  SpacedReview,
  StudyTopic,
  Subject,
} from "../../types/domain";

const semester: Semester = {
  id: "sem-1",
  name: "6º Período (2026/2)",
  shortName: "6º Período",
  code: "P6",
  subgroup: "Subgrupo 3",
  weekAStartDate: "2026-08-03",
  isActive: true,
  isArchived: false,
  createdAt: "2026-08-01T08:00:00.000Z",
};

describe("examPrepEngine", () => {
  it("builds a complete Monday-to-Sunday month calendar with parity and events", () => {
    const classes: ClassSession[] = [
      {
        id: "c1",
        semesterId: "sem-1",
        subjectId: "sub-1",
        locationId: "loc-1",
        dayOfWeek: 1,
        startTime: "08:00",
        endTime: "10:00",
        classType: "practice",
        groupLabel: "Subgrupo 3",
        frequency: "week_a",
        roomOrObs: "",
      },
    ];
    const exams: Exam[] = [
      { id: "e1", semesterId: "sem-1", subjectId: "sub-1", title: "P1", examDate: "2026-08-21", examTime: "08:00", room: "Anfiteatro" },
    ];
    const blocks: FreeWindowBlock[] = [
      {
        id: "b1",
        semesterId: "sem-1",
        dayOfWeek: 2,
        startTime: "14:00",
        endTime: "15:00",
        category: "study",
        title: "Revisao D1",
        recurrence: "weekly",
        dateKey: null,
        subjectId: "sub-1",
        studyFormat: "flashcards",
        examId: null,
        reviewId: null,
        subtypeLabel: "",
        notes: "",
        loggedMinutes: 0,
        completedDates: [],
        createdAt: "2026-08-10T00:00:00Z",
      },
    ];

    const grid = buildMonthCalendarGrid({
      year: 2026,
      monthIndex: 7, // August (0-based)
      todayKey: "2026-08-17",
      semester,
      classes,
      exams,
      freeWindowBlocks: blocks,
    });

    expect(grid.monthTitle).toBe("Agosto 2026");
    expect(grid.weeks.length).toBeGreaterThanOrEqual(5);
    expect(grid.weeks[0].days).toHaveLength(7);

    const aug17 = grid.weeks.flatMap((w) => w.days).find((d) => d.dateKey === "2026-08-17");
    expect(aug17?.isToday).toBe(true);
    expect(aug17?.weekParity).toBe("week_a");
    expect(aug17?.fortnightlyPractices).toHaveLength(1);

    const aug21 = grid.weeks.flatMap((w) => w.days).find((d) => d.dateKey === "2026-08-21");
    expect(aug21?.exams).toHaveLength(1);
  });

  it("allocates exam prep suggestions into real free windows before the exam date without overlapping existing blocks", () => {
    const subject: Subject = {
      id: "sub-1",
      semesterId: "sem-1",
      name: "Cirurgia Geral",
      professor: "Prof. Marcos",
      colorToken: "practice",
      targetTopicsCount: 5,
    };
    const exam: Exam = {
      id: "e1",
      semesterId: "sem-1",
      subjectId: "sub-1",
      title: "P1",
      examDate: "2026-08-21", // Friday
      examTime: "08:00",
      room: "Sala 2",
    };
    const classes: ClassSession[] = [
      {
        id: "c1",
        semesterId: "sem-1",
        subjectId: "sub-1",
        locationId: null,
        dayOfWeek: 4, // Thursday 08:00-10:00 occupied, leaving 10:00-12:00 and 13:00-17:00
        startTime: "08:00",
        endTime: "10:00",
        classType: "theory",
        groupLabel: "Turma",
        frequency: "weekly",
        roomOrObs: "Sala 1",
      },
    ];
    const topics: StudyTopic[] = [
      { id: "t1", semesterId: "sem-1", subjectId: "sub-1", title: "Abdome Agudo", studiedAt: "2026-08-13" },
    ];
    const reviews: SpacedReview[] = [
      { id: "r1", semesterId: "sem-1", topicId: "t1", intervalDays: 7, dueDate: "2026-08-20", completedAt: null },
    ];
    const existingBlocks: FreeWindowBlock[] = [
      {
        id: "b1",
        semesterId: "sem-1",
        dayOfWeek: 4,
        startTime: "10:00",
        endTime: "11:00",
        category: "study",
        title: "Bloco existente",
        recurrence: "weekly",
        dateKey: null,
        subjectId: "sub-1",
        studyFormat: "theory",
        examId: null,
        reviewId: null,
        subtypeLabel: "",
        notes: "",
        loggedMinutes: 0,
        completedDates: [],
        createdAt: "2026-08-15T00:00:00Z",
      },
    ];

    const suggestions = generateExamPrepSuggestions({
      exam,
      subject,
      semester,
      classes,
      topics,
      reviews,
      existingBlocks,
      todayKey: "2026-08-19",
      maxSuggestions: 3,
    });

    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions.length).toBeLessThanOrEqual(3);
    for (const item of suggestions) {
      expect(item.dateKey >= "2026-08-19" && item.dateKey < exam.examDate).toBe(true);
      expect(item.subjectId).toBe("sub-1");
      expect(item.examId).toBe("e1");
    }
    expect(suggestions.some((s) => s.title.includes("Abdome Agudo"))).toBe(true);
  });

  it("suggests the next free block for a review respecting minStartTimeToday and existing blocks", () => {
    const classes: ClassSession[] = [
      {
        id: "c1",
        semesterId: "sem-1",
        subjectId: "sub-1",
        locationId: null,
        dayOfWeek: 3, // Wednesday morning busy 08:00-12:00
        startTime: "08:00",
        endTime: "12:00",
        classType: "theory",
        groupLabel: "Turma",
        frequency: "weekly",
        roomOrObs: "Sala 1",
      },
    ];
    const review: SpacedReview = {
      id: "rev-1",
      semesterId: "sem-1",
      topicId: "top-1",
      intervalDays: 7,
      dueDate: "2026-08-19",
      completedAt: null,
    };
    const existingBlocks: FreeWindowBlock[] = [
      {
        id: "b1",
        semesterId: "sem-1",
        dayOfWeek: 3,
        startTime: "13:00",
        endTime: "14:00",
        category: "study",
        title: "Existente",
        recurrence: "once",
        dateKey: "2026-08-19",
        subjectId: "sub-1",
        studyFormat: "theory",
        examId: null,
        reviewId: null,
        subtypeLabel: "",
        notes: "",
        loggedMinutes: 0,
        completedDates: [],
        createdAt: "2026-08-15T00:00:00Z",
      },
    ];

    // Morning occupied, 13:00-14:00 occupied, minStartTimeToday 15:00 -> should schedule at 15:00-15:45
    const block = suggestNextFreeBlockForReview({
      review,
      topicTitle: "Trauma Abdominal",
      subjectId: "sub-1",
      semester,
      classes,
      existingBlocks,
      todayKey: "2026-08-19",
      minStartTimeToday: "15:00",
    });

    expect(block).not.toBeNull();
    expect(block?.dateKey).toBe("2026-08-19");
    expect(block?.startTime).toBe("15:00");
    expect(block?.endTime).toBe("15:45");
    expect(block?.reviewId).toBe("rev-1");
    expect(block?.title).toBe("Revisão D+7: Trauma Abdominal");
  });

  it("returns empty suggestions when reopening exam prep for an already-planned exam", () => {
    const subject: Subject = {
      id: "sub-1",
      semesterId: "sem-1",
      name: "Cirurgia Geral",
      professor: "Prof. Marcos",
      colorToken: "practice",
      targetTopicsCount: 5,
    };
    const exam: Exam = {
      id: "e1",
      semesterId: "sem-1",
      subjectId: "sub-1",
      title: "P1",
      examDate: "2026-08-21",
      examTime: "08:00",
      room: "Sala 2",
    };

    const firstSuggestions = generateExamPrepSuggestions({
      exam,
      subject,
      semester,
      classes: [],
      topics: [
        {
          id: "t1",
          semesterId: "sem-1",
          subjectId: "sub-1",
          title: "Abdome Agudo",
          studiedAt: "2026-08-13",
        },
      ],
      reviews: [],
      existingBlocks: [],
      todayKey: "2026-08-17",
      maxSuggestions: 4,
    });
    expect(firstSuggestions).toHaveLength(4);

    const plannedBlocks: FreeWindowBlock[] = firstSuggestions.map((s) => ({
      id: s.id,
      semesterId: "sem-1",
      dayOfWeek: s.dayOfWeek,
      startTime: s.startTime,
      endTime: s.endTime,
      category: "study",
      title: s.title,
      recurrence: "once",
      dateKey: s.dateKey,
      subjectId: s.subjectId,
      studyFormat: s.studyFormat,
      examId: s.examId,
      reviewId: s.reviewId,
      subtypeLabel: "Véspera de prova",
      notes: "",
      completedDates: [],
      loggedMinutes: 0,
      focusLogs: {},
      createdAt: "2026-08-17T08:00:00.000Z",
    }));

    const replanned = generateExamPrepSuggestions({
      exam,
      subject,
      semester,
      classes: [],
      topics: [
        {
          id: "t1",
          semesterId: "sem-1",
          subjectId: "sub-1",
          title: "Abdome Agudo",
          studiedAt: "2026-08-13",
        },
      ],
      reviews: [],
      existingBlocks: plannedBlocks,
      todayKey: "2026-08-17",
      maxSuggestions: 4,
    });
    expect(replanned).toEqual([]);
  });

  it("returns null in suggestNextFreeBlockForReview when reviewId is already scheduled", () => {
    const review: SpacedReview = {
      id: "rev-dup",
      semesterId: "sem-1",
      topicId: "top-1",
      intervalDays: 1,
      dueDate: "2026-08-19",
      completedAt: null,
    };
    const existingBlocks: FreeWindowBlock[] = [
      {
        id: "b-existing",
        semesterId: "sem-1",
        dayOfWeek: 3,
        startTime: "08:00",
        endTime: "08:45",
        category: "review",
        title: "Revisão D+1: Sepse",
        recurrence: "once",
        dateKey: "2026-08-19",
        subjectId: "sub-1",
        studyFormat: "summary",
        examId: null,
        reviewId: "rev-dup",
        subtypeLabel: "Revisão 1d",
        notes: "",
        loggedMinutes: 0,
        completedDates: [],
        createdAt: "2026-08-19T07:00:00Z",
      },
    ];

    const suggestion = suggestNextFreeBlockForReview({
      review,
      topicTitle: "Sepse",
      subjectId: "sub-1",
      semester,
      classes: [],
      existingBlocks,
      todayKey: "2026-08-19",
    });

    expect(suggestion).toBeNull();
  });

  it("places exam prep suggestions as close to the exam date as possible in chronological order", () => {
    const subject: Subject = {
      id: "sub-1",
      semesterId: "sem-1",
      name: "Cirurgia Geral",
      professor: "Prof. Marcos",
      colorToken: "practice",
      targetTopicsCount: 5,
    };
    // Exam on Friday 2026-08-28, today is Tuesday 2026-08-18 -> closest weekday before exam is Thu 2026-08-27
    const exam: Exam = {
      id: "e-far",
      semesterId: "sem-1",
      subjectId: "sub-1",
      title: "P2",
      examDate: "2026-08-28",
      examTime: "08:00",
      room: "Sala 1",
    };

    const suggestions = generateExamPrepSuggestions({
      exam,
      subject,
      semester,
      classes: [],
      topics: [],
      reviews: [],
      existingBlocks: [],
      todayKey: "2026-08-18",
      maxSuggestions: 4,
    });

    expect(suggestions).toHaveLength(4);
    expect(suggestions.every((s) => s.dateKey >= "2026-08-26" && s.dateKey <= "2026-08-27")).toBe(true);
    expect(suggestions.some((s) => s.dateKey === "2026-08-27")).toBe(true);
    for (let i = 1; i < suggestions.length; i += 1) {
      const prev = `${suggestions[i - 1].dateKey}T${suggestions[i - 1].startTime}`;
      const curr = `${suggestions[i].dateKey}T${suggestions[i].startTime}`;
      expect(prev <= curr).toBe(true);
    }

    expect(getDefaultPrepDateKey("2026-08-28", "2026-08-18")).toBe("2026-08-27");
    // Exam on Monday 2026-08-24 -> skips Sun/Sat back to Friday 2026-08-21
    expect(getDefaultPrepDateKey("2026-08-24", "2026-08-18")).toBe("2026-08-21");
  });

  it("populates theoryClasses, practiceClasses (weekly + fortnightly), and spaced reviews including weekends in monthly grid", () => {
    const classes: ClassSession[] = [
      {
        id: "c-prac-weekly",
        semesterId: "sem-1",
        subjectId: "sub-1",
        locationId: "loc-1",
        dayOfWeek: 1,
        startTime: "08:00",
        endTime: "10:00",
        classType: "practice",
        groupLabel: "Subgrupo 3",
        frequency: "weekly",
        roomOrObs: "",
      },
      {
        id: "c-theo-weekly",
        semesterId: "sem-1",
        subjectId: "sub-2",
        locationId: null,
        dayOfWeek: 1,
        startTime: "14:00",
        endTime: "16:00",
        classType: "theory",
        groupLabel: "TODOS",
        frequency: "weekly",
        roomOrObs: "Sala 101",
      },
    ];
    const reviews: SpacedReview[] = [
      {
        id: "rev-mon",
        semesterId: "sem-1",
        topicId: "top-1",
        intervalDays: 1,
        dueDate: "2026-08-17",
        completedAt: null,
      },
      {
        id: "rev-sat",
        semesterId: "sem-1",
        topicId: "top-1",
        intervalDays: 7,
        dueDate: "2026-08-22", // Saturday
        completedAt: null,
      },
    ];

    const grid = buildMonthCalendarGrid({
      year: 2026,
      monthIndex: 7,
      todayKey: "2026-08-17",
      semester,
      classes,
      exams: [],
      freeWindowBlocks: [],
      reviews,
    });

    const allDays = grid.weeks.flatMap((w) => w.days);
    const aug17 = allDays.find((d) => d.dateKey === "2026-08-17");
    expect(aug17?.practiceClasses).toHaveLength(1);
    expect(aug17?.theoryClasses).toHaveLength(1);
    expect(aug17?.reviews.map((r) => r.id)).toEqual(["rev-mon"]);

    const aug22 = allDays.find((d) => d.dateKey === "2026-08-22");
    expect(aug22?.dayOfWeek).toBe(6);
    expect(aug22?.reviews.map((r) => r.id)).toEqual(["rev-sat"]);
  });

  it("schedules a future review on its dueDate (or next weekday) instead of todayKey", () => {
    // todayKey = Tue 2026-08-18; review dueDate = Thu 2026-08-20
    const futureReview: SpacedReview = {
      id: "rev-future",
      semesterId: "sem-1",
      topicId: "top-1",
      intervalDays: 7,
      dueDate: "2026-08-20",
      completedAt: null,
    };

    const block = suggestNextFreeBlockForReview({
      review: futureReview,
      topicTitle: "Insuficiência Cardíaca",
      subjectId: "sub-1",
      semester,
      classes: [],
      existingBlocks: [],
      todayKey: "2026-08-18",
    });

    expect(block).not.toBeNull();
    expect(block?.dateKey).toBe("2026-08-20");
    expect(block?.dayOfWeek).toBe(4);
  });

  it("excludes topics linked to another exam from exam prep suggestions", () => {
    const subject: Subject = {
      id: "sub-1",
      semesterId: "sem-1",
      name: "Clínica Médica",
      professor: "Dra. Ana",
      colorToken: "theory",
      targetTopicsCount: 5,
    };
    const examP1: Exam = {
      id: "e1",
      semesterId: "sem-1",
      subjectId: "sub-1",
      title: "P1",
      examDate: "2026-08-21",
      examTime: "08:00",
      room: "Sala 1",
    };
    const topics: StudyTopic[] = [
      { id: "t-p1", semesterId: "sem-1", subjectId: "sub-1", examId: "e1", title: "Insuficiência Cardíaca", studiedAt: "2026-08-18" },
      { id: "t-p2", semesterId: "sem-1", subjectId: "sub-1", examId: "e2", title: "Tema exclusivo da P2", studiedAt: "2026-08-18" },
    ];
    const suggestions = generateExamPrepSuggestions({
      exam: examP1,
      subject,
      semester,
      classes: [],
      topics,
      reviews: [],
      existingBlocks: [],
      todayKey: "2026-08-19",
      maxSuggestions: 4,
    });

    expect(suggestions.some((s) => s.title.includes("Insuficiência Cardíaca"))).toBe(true);
    expect(suggestions.some((s) => s.title.includes("Tema exclusivo da P2"))).toBe(false);
  });
});
