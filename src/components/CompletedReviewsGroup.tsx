import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { formatShortPtDate } from "../lib/dateUtils";
import { FADE } from "../lib/motion";
import { classifyCompletionTiming } from "../lib/studyEngine";
import type { SpacedReview } from "../types/domain";

export function CompletionTimingChip({ review }: { review: SpacedReview }) {
  const timing = classifyCompletionTiming(review);
  if (!timing) return null;
  const label =
    timing.kind === "late"
      ? `Estava atrasada ${timing.daysLate}d`
      : timing.kind === "early"
        ? `Adiantada · era ${formatShortPtDate(timing.dueDate)}`
        : "Do dia";
  return (
    <span className="inline-flex items-center px-sm py-xs rounded-full bg-surface-subtle border border-outline font-label text-label-sm text-on-surface-secondary tabular-nums">
      {label}
    </span>
  );
}

interface CompletedReviewsGroupProps {
  count: number;
  /** Header text before the count. Defaults to "Concluídas hoje". */
  label?: string;
  children: ReactNode;
}

/** Collapsible "<label> (N)" group of finished reviews, closed by default. */
export function CompletedReviewsGroup({
  count,
  label = "Concluídas hoje",
  children,
}: CompletedReviewsGroupProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  if (count === 0) return null;

  return (
    <div className="flex flex-col gap-xs">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="self-start inline-flex items-center gap-xs min-h-[40px] px-xs -mx-xs rounded-sm font-label text-label-md text-on-surface-secondary hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform duration-120 ease-out ${
            open ? "rotate-0" : "-rotate-90"
          }`}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span className="tabular-nums">
          {label} ({count})
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open ? (
          <m.div
            key="completed-reviews"
            id={panelId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={FADE}
            className="overflow-hidden"
          >
            {children}
          </m.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
