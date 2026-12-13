import type { ExamReadiness } from "./studyEngine";

export type ExamSummaryTone = "neutral" | "warning" | "success";

export interface ExamCardSummary {
  /** One pt-BR sentence for the exam card, e.g. "3 de 5 temas prontos · 1 atrasado". */
  text: string;
  tone: ExamSummaryTone;
  /**
   * 0–100 for the card's thin bar: share of reviews due up to the exam already done, so
   * partial work shows before a topic is fully "pronto".
   */
  percent: number;
}

/** Condenses an exam's readiness into the single status line shown on its card. */
export function summarizeExamReadiness(
  readiness: ExamReadiness,
): ExamCardSummary {
  const { totalTopics, readyTopics, overdueTopics } = readiness;
  if (totalTopics === 0) {
    return { text: "Nenhum tema estudado ainda", tone: "neutral", percent: 0 };
  }

  const { reviewsBeforeExam, completedReviewsBeforeExam } = readiness;
  const percent =
    reviewsBeforeExam > 0
      ? Math.round((completedReviewsBeforeExam / reviewsBeforeExam) * 100)
      : 0;
  if (overdueTopics === 0 && readyTopics === totalTopics) {
    return {
      text:
        totalTopics === 1
          ? "Tema pronto para a prova"
          : `Todos os ${totalTopics} temas prontos`,
      tone: "success",
      percent: 100,
    };
  }

  const base = `${readyTopics} de ${totalTopics} ${totalTopics === 1 ? "tema pronto" : "temas prontos"}`;
  if (overdueTopics > 0) {
    return {
      text: `${base} · ${overdueTopics} atrasado${overdueTopics === 1 ? "" : "s"}`,
      tone: "warning",
      percent,
    };
  }
  return { text: base, tone: "neutral", percent };
}
