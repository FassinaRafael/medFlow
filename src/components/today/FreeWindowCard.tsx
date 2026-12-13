import { Play } from "lucide-react";
import { FreeBlockCategoryIcon } from "../FreeWindowPlannerSheet";
import { AnimatedCheck } from "../MotionPrimitives";
import { formatCompactDuration } from "../../lib/dateUtils";
import { formatMinutesBrief, isBlockCompletedOnDate } from "../../lib/freeWindowEngine";
import type { FreeWindowBlock } from "../../types/domain";

interface FreeWindowCardProps {
  variant: "mobile" | "desktop";
  startTime: string;
  endTime: string;
  durationMinutes: number;
  /** Shown when nothing is planned in the window. */
  label?: string;
  plannedBlocks: FreeWindowBlock[];
  freeMinutes: number;
  dateKey: string;
  isReadOnly: boolean;
  /** The window already ended today: dimmed. */
  isPast: boolean;
  onOpenPlanner: () => void;
  onToggleBlock: (blockId: string) => void;
}

/** A free window row of the Today timeline: time column + planned activities. */
export function FreeWindowCard({
  variant,
  startTime,
  endTime,
  durationMinutes,
  label,
  plannedBlocks,
  freeMinutes,
  dateKey,
  isReadOnly,
  isPast,
  onOpenPlanner,
  onToggleBlock,
}: FreeWindowCardProps) {
  const isDesktop = variant === "desktop";
  const hasPlan = plannedBlocks.length > 0;

  return (
    <div
      className={`grid ${isDesktop ? "grid-cols-[96px_minmax(0,1fr)]" : "grid-cols-[48px_minmax(0,1fr)]"} gap-md items-start transition-opacity duration-120 ease-out ${
        isPast ? "opacity-60" : ""
      }`}
    >
      <div className={`${isDesktop ? "pt-md" : "pt-xs"} flex flex-col items-end tabular-nums`}>
        {isDesktop ? (
          <>
            <span className="font-label text-label-md text-on-surface">
              {startTime} – {endTime}
            </span>
            <span className="font-label text-label-sm text-on-surface-secondary">
              {formatCompactDuration(durationMinutes)}
            </span>
          </>
        ) : (
          <>
            <span className="font-label text-label-md text-on-surface">{startTime}</span>
            <span className="font-label text-label-sm text-on-surface-secondary">{endTime}</span>
          </>
        )}
      </div>

      <article
        className={`min-w-0 overflow-hidden bg-study-window-container border border-dashed border-outline-dashed rounded-lg ${
          isDesktop ? "p-page-margin" : "p-md"
        } flex flex-col gap-sm`}
      >
        <div
          className={`flex ${isDesktop ? "items-center gap-md" : "items-start gap-sm"} justify-between`}
        >
          <div className="min-w-0 flex flex-wrap items-center gap-xs">
            <span
              role="status"
              className="inline-flex items-center px-sm py-xs rounded-full bg-surface-card border border-outline text-on-surface-secondary font-label text-label-sm uppercase tracking-wider"
            >
              Janela Livre
            </span>
            {hasPlan && freeMinutes > 0 ? (
              <span className="font-label text-label-sm text-primary tabular-nums">
                {formatMinutesBrief(freeMinutes)} {isDesktop ? "livres restantes" : "livres"}
              </span>
            ) : null}
          </div>

          {!isReadOnly || hasPlan ? (
            <button
              type="button"
              onClick={onOpenPlanner}
              className={`shrink-0 inline-flex items-center gap-xs rounded-md bg-surface-card border border-outline text-primary transition-colors duration-120 ease-out hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                isDesktop
                  ? "px-md py-sm font-label text-body-medium"
                  : "px-sm py-2 min-h-[40px] font-label text-label-md"
              }`}
            >
              <Play className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>{hasPlan ? "Gerenciar" : "Planejar"}</span>
            </button>
          ) : null}
        </div>

        {hasPlan ? (
          <ul className="min-w-0 flex flex-col gap-xs">
            {plannedBlocks.map((b) => {
              const isDone = isBlockCompletedOnDate(b, dateKey);
              return (
                <li key={b.id} className="min-w-0">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isDone}
                    disabled={isReadOnly}
                    onClick={() => {
                      if (!isReadOnly) onToggleBlock(b.id);
                    }}
                    className={`w-full min-w-0 overflow-hidden bg-surface-card border border-outline rounded-md px-sm py-xs min-h-[40px] flex items-center ${
                      isDesktop ? "gap-sm" : "gap-xs"
                    } text-left hover:bg-surface-subtle`}
                  >
                    <span
                      className={`w-4 h-4 rounded-sm flex items-center justify-center shrink-0 ${
                        isDone
                          ? "bg-primary border border-primary"
                          : "bg-surface border border-outline-dashed"
                      }`}
                    >
                      <AnimatedCheck
                        checked={isDone}
                        className="w-3 h-3 text-on-primary"
                        strokeWidth={1.75}
                      />
                    </span>
                    <FreeBlockCategoryIcon
                      category={b.category}
                      className="w-3.5 h-3.5 text-primary shrink-0"
                    />
                    {isDesktop ? (
                      <>
                        <span className="font-label text-label-sm text-on-surface-secondary tabular-nums shrink-0">
                          {b.startTime} – {b.endTime}
                        </span>
                        <span
                          className={`min-w-0 flex-1 font-body text-body-medium truncate ${
                            isDone ? "line-through text-on-surface-secondary" : "text-on-surface"
                          }`}
                        >
                          {b.title}
                        </span>
                      </>
                    ) : (
                      <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                        <span
                          className={`font-body text-body-md truncate ${
                            isDone ? "line-through text-on-surface-secondary" : "text-on-surface"
                          }`}
                        >
                          {b.title}
                        </span>
                        <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                          {b.startTime} – {b.endTime}
                        </span>
                      </div>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : label ? (
          <p className="font-body text-body-md text-on-surface text-pretty tabular-nums">{label}</p>
        ) : null}
      </article>
    </div>
  );
}
