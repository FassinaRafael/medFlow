import { describe, expect, it } from "vitest";
import type {
  Exam,
  FreeWindowBlock,
  SpacedReview,
  StudyTopic,
  Subject,
} from "../../types/domain";
import {
  computeGradePendings,
  computeWindowGaps,
  placeReviewInWindow,
} from "../gradePendingsEngine";

const SEM = "sem-1";

function review(id: string, dueDate: string, completedAt: string | null = null): SpacedReview {
  return { id, semesterId: SEM, topicId: `topic-${id}`, intervalDays: 7, dueDate, completedAt };
}

function topic(reviewId: string, title: string): StudyTopic {
  return { id: `topic-${reviewId}`, semesterId: SEM, subjectId: "subj-1", title, studiedAt: "2026-12-01" };
}

const subjects: Subject[] = [
  { id: "subj-1", semesterId: SEM, name: "Cardiologia", professor: "", colorToken: "theory" as Subject["colorToken"], targetTopicsCount: 10 },
];

function block(partial: Partial<FreeWindowBlock> & Pick<FreeWindowBlock, "startTime" | "endTime">): FreeWindowBlock {
  return {
    id: partial.id ?? `b-${partial.startTime}`,
    semesterId: SEM,
    dayOfWeek: 3,
    category: "study",
    title: "Bloco",
    recurrence: "once",
    dateKey: "2026-12-16",
    subjectId: null,
    studyFormat: null,
    examId: null,
    reviewId: null,
    subtypeLabel: "",
    notes: "",
    completedDates: [],
    loggedMinutes: 0,
    createdAt: "2026-12-01T00:00:00.000Z",
    ...partial,
  };
}

function exam(id: string, examDate: string, examTime = "08:00"): Exam {
  return { id, semesterId: SEM, subjectId: "subj-1", title: `P${id}`, examDate, examTime, room: "" };
}

describe("computeGradePendings", () => {
  const reviews = [
    review("overdue", "2026-12-10"),
    review("this-week", "2026-12-17"),
    review("scheduled", "2026-12-16"),
    review("next-week", "2026-12-22"),
    review("done", "2026-12-15", "2026-12-15T10:00:00.000Z"),
  ];
  const topics = reviews.map((r) => topic(r.id, `Tema ${r.id}`));
  const blocks = [block({ startTime: "08:00", endTime: "08:45", reviewId: "scheduled" })];

  it("splits open reviews of the viewed week (plus overdue) by scheduling state", () => {
    const result = computeGradePendings({
      reviews,
      topics,
      subjects,
      exams: [],
      blocks,
      weekMondayKey: "2026-12-14",
      todayKey: "2026-12-15",
    });

    expect(result.unscheduled.map((i) => i.review.id)).toEqual(["overdue", "this-week"]);
    expect(result.unscheduled[0].isOverdue).toBe(true);
    expect(result.unscheduled[0].subjectName).toBe("Cardiologia");
    expect(result.unscheduled[1].topicTitle).toBe("Tema this-week");
    expect(result.scheduled.map((i) => i.review.id)).toEqual(["scheduled"]);
    expect(result.scheduled[0].scheduledBlock?.startTime).toBe("08:00");
  });

  it("follows the viewed week while keeping overdue items", () => {
    const result = computeGradePendings({
      reviews,
      topics,
      subjects,
      exams: [],
      blocks,
      weekMondayKey: "2026-12-21",
      todayKey: "2026-12-15",
    });
    expect(result.unscheduled.map((i) => i.review.id)).toEqual(["overdue", "next-week"]);
    expect(result.scheduled).toEqual([]);
  });

  it("lists upcoming exams closest first with a countdown", () => {
    const result = computeGradePendings({
      reviews: [],
      topics: [],
      subjects,
      exams: [
        exam("past", "2026-12-14"),
        exam("far", "2027-01-20"),
        exam("today", "2026-12-15", "14:00"),
        exam("soon", "2026-12-21"),
      ],
      blocks: [],
      weekMondayKey: "2026-12-14",
      todayKey: "2026-12-15",
      maxExams: 2,
    });
    expect(result.upcomingExams.map((e) => [e.exam.id, e.daysUntil])).toEqual([
      ["today", 0],
      ["soon", 6],
    ]);
  });
});

describe("computeWindowGaps", () => {
  it("returns the free intervals around planned blocks", () => {
    const gaps = computeWindowGaps("08:00", "12:00", [
      block({ startTime: "09:00", endTime: "10:00" }),
      block({ startTime: "07:30", endTime: "08:15" }),
    ]);
    expect(gaps).toEqual([
      { start: 8 * 60 + 15, end: 9 * 60 },
      { start: 10 * 60, end: 12 * 60 },
    ]);
  });
});

describe("placeReviewInWindow", () => {
  const base = {
    review: review("r1", "2026-12-16"),
    topicTitle: "Insuficiência cardíaca",
    subjectId: "subj-1",
    semesterId: SEM,
    window: {
      dayOfWeek: 3 as const,
      dateKey: "2026-12-16",
      weekParity: "week_b" as const,
      startTime: "08:00",
      endTime: "12:00",
    },
    todayKey: "2026-12-15",
  };

  it("uses the first gap that fits 45 minutes", () => {
    const result = placeReviewInWindow({
      ...base,
      existingBlocks: [
        block({ startTime: "08:00", endTime: "08:30" }),
        block({ startTime: "09:00", endTime: "10:00" }),
      ],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.block).toMatchObject({
      startTime: "10:00",
      endTime: "10:45",
      dateKey: "2026-12-16",
      recurrence: "once",
      category: "review",
      reviewId: "r1",
      title: "Revisão D+7: Insuficiência cardíaca",
    });
  });

  it("falls back to a 30-minute gap when nothing longer is left", () => {
    const result = placeReviewInWindow({
      ...base,
      existingBlocks: [block({ startTime: "08:35", endTime: "12:00" })],
    });
    expect(result.ok && [result.block.startTime, result.block.endTime]).toEqual(["08:00", "08:35"]);
  });

  it("refuses full windows, past windows and reviews already scheduled", () => {
    expect(
      placeReviewInWindow({ ...base, existingBlocks: [block({ startTime: "08:00", endTime: "11:40" })] }),
    ).toEqual({ ok: false, reason: "no_room" });
    expect(placeReviewInWindow({ ...base, todayKey: "2026-12-17", existingBlocks: [] })).toEqual({
      ok: false,
      reason: "window_past",
    });
    expect(
      placeReviewInWindow({
        ...base,
        existingBlocks: [block({ startTime: "14:00", endTime: "14:45", reviewId: "r1" })],
      }),
    ).toEqual({ ok: false, reason: "already_scheduled" });
  });

  it("never starts before the current time on today's window", () => {
    const today = { ...base, todayKey: "2026-12-16" };
    const result = placeReviewInWindow({ ...today, existingBlocks: [], minStartTimeToday: "10:30" });
    expect(result.ok && result.block.startTime).toBe("10:30");
    expect(
      placeReviewInWindow({ ...today, existingBlocks: [], minStartTimeToday: "12:00" }),
    ).toEqual({ ok: false, reason: "window_past" });
  });
});
