import { AnimatePresence, m } from "motion/react";
import { FADE, FADE_EXIT } from "../lib/motion";
import type { ReviewRating } from "../lib/studyEngine";

interface ReviewRatingPromptProps {
  open: boolean;
  topicTitle: string;
  onRate: (rating: ReviewRating) => void;
  /** Tighter horizontal padding for the Today side column. */
  compact?: boolean;
}

const OPTIONS: ReadonlyArray<{ rating: ReviewRating; label: string; hint: string }> = [
  { rating: "hard", label: "Difícil", hint: "antecipa a próxima revisão" },
  { rating: "ok", label: "Ok", hint: "mantém o cronograma" },
  { rating: "easy", label: "Fácil", hint: "adia a próxima revisão" },
];

/**
 * Self-rating shown right after a review is completed. Adapts the topic's
 * next review (see `planReviewAdjustment`). Ignoring it keeps the schedule.
 */
export function ReviewRatingPrompt({ open, topicTitle, onRate, compact = false }: ReviewRatingPromptProps) {
  return (
    <AnimatePresence initial={false}>
      {open ? (
        <m.div
          key="review-rating"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0, transition: FADE_EXIT }}
          transition={FADE}
          className="overflow-hidden"
        >
          <div
            role="group"
            aria-label={`Como foi a revisão de ${topicTitle}?`}
            className={`${compact ? "px-sm" : "px-md"} py-xs bg-surface-subtle/60 border-t border-outline/60 flex items-center justify-between gap-xs flex-wrap`}
          >
            <div className="flex flex-col">
              <span className="font-label text-label-sm text-on-surface">Como foi?</span>
              <span className="font-label text-[11px] text-on-surface-secondary">
                Difícil antecipa a próxima · Fácil adia
              </span>
            </div>
            <div className="flex items-center gap-xs">
              {OPTIONS.map((option) => (
                <button
                  key={option.rating}
                  type="button"
                  title={option.hint}
                  onClick={() => onRate(option.rating)}
                  className="min-h-[40px] lg:min-h-[30px] px-sm rounded-sm bg-surface-card border border-outline font-label text-label-sm text-on-surface-secondary hover:text-on-surface hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </m.div>
      ) : null}
    </AnimatePresence>
  );
}
