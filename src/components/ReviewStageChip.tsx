import { getReviewStage } from "../lib/reviewGuide";
import type { SpacedReview } from "../types/domain";

/** "●●○ 2ª revisão": shows how far the topic is in its 3-step review cycle. */
export function ReviewStageChip({ intervalDays }: { intervalDays: SpacedReview["intervalDays"] }) {
  const stage = getReviewStage(intervalDays);
  return (
    <span
      className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-warning-container text-warning font-label text-label-sm tabular-nums"
      title={`${stage.label} de ${stage.total}`}
    >
      <span className="inline-flex items-center gap-[3px]" aria-hidden="true">
        {Array.from({ length: stage.total }, (_, i) => (
          <span
            key={i}
            className={`w-1.5 h-1.5 rounded-full ${i < stage.step ? "bg-warning" : "border border-warning/60"}`}
          />
        ))}
      </span>
      <span>
        {stage.label}
        <span className="sr-only"> de {stage.total}</span>
      </span>
    </span>
  );
}
