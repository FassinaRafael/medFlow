import { describe, expect, it } from "vitest";
import { summarizeExamReadiness } from "../examCardSummary";
import type { ExamReadiness } from "../studyEngine";

const readiness = (patch: Partial<ExamReadiness>): ExamReadiness => ({
  topics: [],
  totalTopics: 0,
  readyTopics: 0,
  overdueTopics: 0,
  reviewsBeforeExam: 0,
  completedReviewsBeforeExam: 0,
  ...patch,
});

describe("summarizeExamReadiness", () => {
  it("says so when no topic of the subject was studied", () => {
    expect(summarizeExamReadiness(readiness({}))).toEqual({
      text: "Nenhum tema estudado ainda",
      tone: "neutral",
      percent: 0,
    });
  });

  it("counts ready topics out of the total", () => {
    expect(
      summarizeExamReadiness(readiness({ totalTopics: 5, readyTopics: 3 }))
        .text,
    ).toBe("3 de 5 temas prontos");
  });

  it("fills the bar with reviews done, so partial work shows", () => {
    expect(
      summarizeExamReadiness(
        readiness({
          totalTopics: 2,
          readyTopics: 0,
          reviewsBeforeExam: 4,
          completedReviewsBeforeExam: 1,
        }),
      ),
    ).toEqual({ text: "0 de 2 temas prontos", tone: "neutral", percent: 25 });
    expect(summarizeExamReadiness(readiness({ totalTopics: 2 })).percent).toBe(
      0,
    );
  });

  it("uses the singular for a single topic", () => {
    expect(
      summarizeExamReadiness(readiness({ totalTopics: 1, readyTopics: 0 }))
        .text,
    ).toBe("0 de 1 tema pronto");
  });

  it("celebrates calmly when every topic is ready", () => {
    expect(
      summarizeExamReadiness(readiness({ totalTopics: 4, readyTopics: 4 })),
    ).toEqual({
      text: "Todos os 4 temas prontos",
      tone: "success",
      percent: 100,
    });
    expect(
      summarizeExamReadiness(readiness({ totalTopics: 1, readyTopics: 1 }))
        .text,
    ).toBe("Tema pronto para a prova");
  });

  it("flags overdue topics with a warning tone", () => {
    expect(
      summarizeExamReadiness(
        readiness({ totalTopics: 5, readyTopics: 2, overdueTopics: 1 }),
      ),
    ).toEqual({
      text: "2 de 5 temas prontos · 1 atrasado",
      tone: "warning",
      percent: 0,
    });
    expect(
      summarizeExamReadiness(
        readiness({ totalTopics: 5, readyTopics: 0, overdueTopics: 3 }),
      ).text,
    ).toBe("0 de 5 temas prontos · 3 atrasados");
  });
});
