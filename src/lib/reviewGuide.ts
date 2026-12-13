import type { SpacedReview } from "../types/domain";

/** Plain-language view of where a review sits in the D+1 → D+7 → D+15 ladder. */
export interface ReviewStage {
  step: 1 | 2 | 3;
  total: 3;
  /** e.g. "2ª revisão" */
  label: string;
  /** One-line suggestion of how to review at this step. */
  tip: string;
}

const STAGES: Record<SpacedReview["intervalDays"], ReviewStage> = {
  1: {
    step: 1,
    total: 3,
    label: "1ª revisão",
    tip: "Releia o resumo e tente lembrar os pontos-chave.",
  },
  7: { step: 2, total: 3, label: "2ª revisão", tip: "Resolva algumas questões sobre o tema." },
  15: {
    step: 3,
    total: 3,
    label: "3ª revisão",
    tip: "Explique o tema em voz alta, sem consultar.",
  },
};

export function getReviewStage(intervalDays: SpacedReview["intervalDays"]): ReviewStage {
  return STAGES[intervalDays];
}

/** Earliest pending review of a topic, ignoring `excludeId` (e.g. the one just completed). */
export function getNextPendingReviewForTopic(
  reviews: SpacedReview[],
  topicId: string,
  excludeId: string,
): SpacedReview | null {
  return (
    reviews
      .filter((r) => r.topicId === topicId && r.id !== excludeId && r.completedAt === null)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0] ?? null
  );
}

/** Earliest due date of a pending review strictly after `todayKey`, or null. */
export function getNextReviewDateAfter(reviews: SpacedReview[], todayKey: string): string | null {
  let next: string | null = null;
  for (const r of reviews) {
    if (r.completedAt !== null || r.dueDate <= todayKey) continue;
    if (next === null || r.dueDate < next) next = r.dueDate;
  }
  return next;
}
