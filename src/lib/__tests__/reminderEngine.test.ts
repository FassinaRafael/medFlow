import { describe, expect, it } from "vitest";
import {
  buildDailyDigest,
  describeDigestItem,
  EXAM_ALERT_WINDOW_DAYS,
  type DigestItem,
} from "../reminderEngine";
import type {
  ClassAttendance,
  Exam,
  SpacedReview,
  StudyTopic,
  Subject,
} from "../../types/domain";

const TODAY = "2026-08-17";

function makeSubject(overrides: Partial<Subject> = {}): Subject {
  return {
    id: "sub-1",
    semesterId: "sem-1",
    name: "Cardiologia",
    ...overrides,
  } as Subject;
}

function makeExam(overrides: Partial<Exam> = {}): Exam {
  return {
    id: "exam-1",
    semesterId: "sem-1",
    subjectId: "sub-1",
    title: "P1",
    examDate: "2026-08-20",
    examTime: "08:00",
    room: "",
    ...overrides,
  };
}

function makeReview(overrides: Partial<SpacedReview> = {}): SpacedReview {
  return {
    id: "rev-1",
    semesterId: "sem-1",
    topicId: "topic-1",
    intervalDays: 1,
    dueDate: TODAY,
    completedAt: null,
    ...overrides,
  };
}

function makeAbsence(id: string, subjectId = "sub-1"): ClassAttendance {
  return {
    id,
    semesterId: "sem-1",
    subjectId,
    classId: "cls-1",
    dateKey: "2026-08-10",
    status: "absent",
    updatedAt: "2026-08-10T10:00:00.000Z",
  };
}

const EMPTY = {
  todayKey: TODAY,
  exams: [] as Exam[],
  subjects: [] as Subject[],
  topics: [] as StudyTopic[],
  reviews: [] as SpacedReview[],
  attendance: [] as ClassAttendance[],
};

describe("buildDailyDigest", () => {
  it("returns no items and a zero badge when there is nothing to flag", () => {
    const digest = buildDailyDigest(EMPTY);
    expect(digest.items).toEqual([]);
    expect(digest.badgeCount).toBe(0);
    expect(digest.signature).toBe("");
  });

  it("flags exams inside the alert window, including today, and skips past or far ones", () => {
    const digest = buildDailyDigest({
      ...EMPTY,
      subjects: [makeSubject()],
      exams: [
        makeExam({ id: "today", examDate: TODAY }),
        makeExam({ id: "edge", examDate: "2026-08-24" }),
        makeExam({ id: "far", examDate: "2026-08-25" }),
        makeExam({ id: "past", examDate: "2026-08-16" }),
      ],
    });
    const ids = digest.items.map((i) => (i.kind === "exam" ? i.examId : i.kind));
    expect(ids).toEqual(["today", "edge"]);
    expect(EXAM_ALERT_WINDOW_DAYS).toBe(7);
  });

  it("includes the exam's overdue topic count from its readiness", () => {
    const digest = buildDailyDigest({
      ...EMPTY,
      subjects: [makeSubject()],
      exams: [makeExam()],
      topics: [
        { id: "topic-1", semesterId: "sem-1", subjectId: "sub-1", title: "IC", studiedAt: "2026-08-01" },
      ],
      reviews: [makeReview({ dueDate: "2026-08-10" })],
    });
    const exam = digest.items.find((i) => i.kind === "exam");
    expect(exam).toMatchObject({ kind: "exam", daysLeft: 3, overdueTopics: 1 });
  });

  it("flags subjects at or near the absence limit but not comfortable ones", () => {
    const subjects = [
      makeSubject({ id: "near", name: "Pediatria", maxAbsences: 4 }),
      makeSubject({ id: "limit", name: "Cirurgia", maxAbsences: 2 }),
      makeSubject({ id: "ok", name: "Clínica", maxAbsences: 10 }),
    ];
    const attendance = [
      makeAbsence("a1", "near"),
      makeAbsence("a2", "near"),
      makeAbsence("a3", "near"),
      makeAbsence("b1", "limit"),
      makeAbsence("b2", "limit"),
      makeAbsence("c1", "ok"),
    ];
    const digest = buildDailyDigest({ ...EMPTY, subjects, attendance });
    const absenceItems = digest.items.filter(
      (i): i is Extract<DigestItem, { kind: "absences" }> => i.kind === "absences",
    );
    expect(absenceItems.map((i) => [i.subjectId, i.remaining, i.limitReached])).toEqual([
      ["limit", 0, true],
      ["near", 1, false],
    ]);
  });

  it("counts only reviews past due as overdue, while the badge counts all pending up to today", () => {
    const digest = buildDailyDigest({
      ...EMPTY,
      reviews: [
        makeReview({ id: "r1", dueDate: "2026-08-15" }),
        makeReview({ id: "r2", dueDate: "2026-08-16" }),
        makeReview({ id: "r3", dueDate: TODAY }),
        makeReview({ id: "r4", dueDate: "2026-08-14", completedAt: "2026-08-14T10:00:00.000Z" }),
        makeReview({ id: "r5", dueDate: "2026-08-18" }),
      ],
    });
    expect(digest.badgeCount).toBe(3);
    expect(digest.items).toEqual([
      { kind: "overdueReviews", count: 2, oldestDueDate: "2026-08-15" },
    ]);
  });

  it("orders urgent items first: exam within a day, reached limit, other exams, warnings, overdue reviews", () => {
    const digest = buildDailyDigest({
      ...EMPTY,
      subjects: [
        makeSubject({ id: "sub-1", maxAbsences: 2 }),
        makeSubject({ id: "sub-2", name: "Pediatria", maxAbsences: 4 }),
      ],
      exams: [
        makeExam({ id: "later", examDate: "2026-08-22" }),
        makeExam({ id: "tomorrow", examDate: "2026-08-18" }),
      ],
      attendance: [
        makeAbsence("a1"),
        makeAbsence("a2"),
        makeAbsence("b1", "sub-2"),
        makeAbsence("b2", "sub-2"),
        makeAbsence("b3", "sub-2"),
      ],
      reviews: [makeReview({ dueDate: "2026-08-10" })],
    });
    const order = digest.items.map((i) =>
      i.kind === "exam" ? `exam:${i.examId}` : i.kind === "absences" ? `abs:${i.subjectId}` : i.kind,
    );
    expect(order).toEqual([
      "exam:tomorrow",
      "abs:sub-1",
      "exam:later",
      "abs:sub-2",
      "overdueReviews",
    ]);
  });

  it("produces a signature that changes when the content changes", () => {
    const base = { ...EMPTY, subjects: [makeSubject()], exams: [makeExam()] };
    const a = buildDailyDigest(base);
    const b = buildDailyDigest(base);
    const c = buildDailyDigest({ ...base, todayKey: "2026-08-18" });
    expect(a.signature).not.toBe("");
    expect(a.signature).toBe(b.signature);
    expect(a.signature).not.toBe(c.signature);
  });
});

describe("describeDigestItem", () => {
  it("describes exams relative to today with time and readiness", () => {
    expect(
      describeDigestItem(
        { kind: "exam", examId: "e", subjectId: "s", title: "P1", examDate: TODAY, examTime: "08:00", daysLeft: 0, overdueTopics: 0 },
        "Cardiologia",
      ),
    ).toEqual({ title: "Prova hoje: Cardiologia · P1", detail: "às 08:00" });

    expect(
      describeDigestItem(
        { kind: "exam", examId: "e", subjectId: "s", title: "P1", examDate: "2026-08-18", examTime: "", daysLeft: 1, overdueTopics: 2 },
        "Cardiologia",
      ),
    ).toEqual({ title: "Prova amanhã: Cardiologia · P1", detail: "2 temas com revisão atrasada" });

    expect(
      describeDigestItem(
        { kind: "exam", examId: "e", subjectId: "s", title: "P1", examDate: "2026-08-22", examTime: "14:00", daysLeft: 5, overdueTopics: 1 },
        undefined,
      ),
    ).toEqual({ title: "Prova em 5 dias: P1", detail: "22/08 às 14:00 · 1 tema com revisão atrasada" });
  });

  it("describes absence allowance", () => {
    expect(
      describeDigestItem(
        { kind: "absences", subjectId: "s", absences: 2, maxAbsences: 2, remaining: 0, limitReached: true },
        "Cirurgia",
      ),
    ).toEqual({ title: "Cirurgia: limite de faltas atingido", detail: "2 de 2 faltas usadas" });

    expect(
      describeDigestItem(
        { kind: "absences", subjectId: "s", absences: 3, maxAbsences: 4, remaining: 1, limitReached: false },
        "Pediatria",
      ),
    ).toEqual({ title: "Pediatria: pode faltar mais 1 vez", detail: "3 de 4 faltas usadas" });
  });

  it("describes overdue reviews", () => {
    expect(
      describeDigestItem({ kind: "overdueReviews", count: 1, oldestDueDate: "2026-08-15" }, undefined),
    ).toEqual({ title: "1 revisão atrasada", detail: "A mais antiga venceu em 15/08" });
    expect(
      describeDigestItem({ kind: "overdueReviews", count: 3, oldestDueDate: "2026-08-15" }, undefined),
    ).toEqual({ title: "3 revisões atrasadas", detail: "A mais antiga venceu em 15/08" });
  });
});
