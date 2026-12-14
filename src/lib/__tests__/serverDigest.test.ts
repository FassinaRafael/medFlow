import { describe, expect, it } from "vitest";
import {
  composeUserDigest,
  DEFAULT_DIGEST_PREFS,
  digestPrefsFromRow,
  digestPrefsToRow,
  examFromRow,
  reviewFromRow,
  topicFromRow,
} from "../serverDigest";

describe("row mappers", () => {
  it("maps exam and review rows, trimming date columns to date keys", () => {
    expect(
      examFromRow({
        id: "e1",
        semester_id: "sem",
        subject_id: "s1",
        title: "P1",
        exam_date: "2026-08-18T00:00:00",
        exam_time: "08:00",
        room: "Sala 2",
      }),
    ).toEqual({
      id: "e1",
      semesterId: "sem",
      subjectId: "s1",
      title: "P1",
      examDate: "2026-08-18",
      examTime: "08:00",
      room: "Sala 2",
    });
    expect(
      reviewFromRow({ id: "r", semester_id: "sem", topic_id: "t", interval_days: 7, due_date: "2026-08-17", completed_at: null }),
    ).toMatchObject({ intervalDays: 7, dueDate: "2026-08-17", completedAt: null });
    expect(
      topicFromRow({ id: "t1", semester_id: "sem", subject_id: "s1", exam_id: "e1", title: "Sepse", studied_at: "2026-08-10" }),
    ).toEqual({ id: "t1", semesterId: "sem", subjectId: "s1", examId: "e1", title: "Sepse", studiedAt: "2026-08-10" });
  });
});

describe("digest prefs mapping", () => {
  it("defaults missing rows and invalid values", () => {
    expect(digestPrefsFromRow(null)).toEqual(DEFAULT_DIGEST_PREFS);
    expect(digestPrefsFromRow({ digest_time: "25:00", include_exams: false })).toEqual({
      ...DEFAULT_DIGEST_PREFS,
      includeExams: false,
    });
  });

  it("round-trips through a row", () => {
    const prefs = { ...DEFAULT_DIGEST_PREFS, digestTime: "21:30", includeReviews: false };
    expect(digestPrefsFromRow(digestPrefsToRow("u", prefs, "2026-12-13T00:00:00Z"))).toEqual(prefs);
  });
});

describe("composeUserDigest", () => {
  it("builds the notification from database rows", () => {
    const content = composeUserDigest(
      {
        subjects: [{ id: "s1", semester_id: "sem", name: "Cardiologia", max_absences: 6 }],
        exams: [{ id: "e1", semester_id: "sem", subject_id: "s1", title: "P1", exam_date: "2026-08-17", exam_time: "08:00" }],
        topics: [],
        reviews: [{ id: "r", semester_id: "sem", topic_id: "t", interval_days: 1, due_date: "2026-08-17", completed_at: null }],
        attendance: [],
      },
      "2026-08-17",
      DEFAULT_DIGEST_PREFS,
    );
    expect(content).toMatchObject({
      title: "Prova hoje: Cardiologia · P1",
      body: "1 revisão para hoje",
    });
  });

  it("returns null when nothing is pending", () => {
    expect(
      composeUserDigest(
        { subjects: [], exams: [], topics: [], reviews: [], attendance: [] },
        "2026-08-17",
        DEFAULT_DIGEST_PREFS,
      ),
    ).toBeNull();
  });
});
