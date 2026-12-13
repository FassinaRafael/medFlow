import { Sparkles } from "lucide-react";
import { formatShortPtDate } from "../lib/dateUtils";
import {
  summarizeExamReadiness,
  type ExamSummaryTone,
} from "../lib/examCardSummary";
import { getExamUrgencyVariant, type ExamReadiness } from "../lib/studyEngine";
import type { Exam } from "../types/domain";

interface ExamCardProps {
  exam: Exam;
  daysLeft: number;
  readiness: ExamReadiness;
  prepBlocksCount: number;
  isReadOnly: boolean;
  onOpen: () => void;
  /** Opens the prep sheet (topic-by-topic status + study blocks). Hidden on exam day. */
  onPlan?: () => void;
}

const TONE_TEXT: Record<ExamSummaryTone, string> = {
  neutral: "text-on-surface-secondary",
  warning: "text-warning",
  success: "text-primary",
};

/** Compact exam card: when, what, one status line and "Planejar". Details live in the prep sheet. */
export function ExamCard({
  exam,
  daysLeft,
  readiness,
  prepBlocksCount,
  isReadOnly,
  onOpen,
  onPlan,
}: ExamCardProps) {
  const variant = getExamUrgencyVariant(daysLeft);
  const barClass =
    variant === "warning"
      ? "bg-warning"
      : variant === "theory"
        ? "bg-theory"
        : "bg-primary";
  const pillClass =
    variant === "warning"
      ? "bg-warning-container text-warning"
      : variant === "theory"
        ? "bg-theory-container text-theory"
        : "bg-primary-container text-on-primary-container";
  const daysLabel =
    daysLeft === 0 ? "Hoje" : daysLeft === 1 ? "Amanhã" : `${daysLeft} dias`;
  const summary = summarizeExamReadiness(readiness);
  const showPlan = !isReadOnly && onPlan && daysLeft > 0;

  return (
    <article className="w-[228px] lg:w-auto lg:h-full shrink-0 bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex">
      <div className={`w-[3px] shrink-0 ${barClass}`} aria-hidden="true" />
      <div className="p-md flex-1 flex flex-col justify-between gap-sm min-w-0">
        <button
          type="button"
          onClick={() => {
            if (!isReadOnly) onOpen();
          }}
          className="text-left flex flex-col gap-xs min-w-0 transition-transform duration-120 ease-out active:scale-[0.99] motion-reduce:active:scale-100 hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-sm"
        >
          <div className="flex items-center justify-between gap-sm">
            <span
              className={`inline-flex items-center px-sm py-xxs rounded-full font-label text-label-sm tabular-nums ${pillClass}`}
            >
              {daysLabel}
            </span>
            <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
              {formatShortPtDate(exam.examDate)} • {exam.examTime}
            </span>
          </div>
          <h3 className="font-title text-title-md text-on-surface truncate">
            {exam.title}
          </h3>
          {daysLeft <= 1 && exam.room ? (
            <p className="font-body text-body-md text-on-surface-secondary truncate">
              {exam.room}
            </p>
          ) : null}
        </button>

        <div className="flex flex-col gap-xs">
          <p
            className={`font-label text-label-sm tabular-nums ${TONE_TEXT[summary.tone]}`}
          >
            {summary.text}
          </p>
          {readiness.totalTopics > 0 ? (
            <div
              className="h-1 rounded-full bg-outline overflow-hidden"
              aria-hidden="true"
            >
              <div
                className={`h-full rounded-full ${summary.tone === "warning" ? "bg-warning" : "bg-primary"}`}
                style={{ width: `${summary.percent}%` }}
              />
            </div>
          ) : null}
        </div>

        {showPlan || prepBlocksCount > 0 ? (
          <div className="flex items-center justify-between gap-xs">
            <span className="font-label text-[11px] text-on-surface-secondary tabular-nums truncate">
              {prepBlocksCount > 0
                ? `${prepBlocksCount} bloco${prepBlocksCount === 1 ? "" : "s"} na Grade`
                : ""}
            </span>
            {showPlan ? (
              <button
                type="button"
                onClick={onPlan}
                className="inline-flex items-center gap-xs min-h-[32px] px-sm rounded-sm font-label text-label-sm text-primary hover:bg-primary-container shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Sparkles
                  className="w-3.5 h-3.5 shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Planejar</span>
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}
