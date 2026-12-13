import { useId, useState } from "react";
import { BarChart3, ChevronDown, Timer } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { FADE } from "../lib/motion";
import {
  DAILY_FOCUS_GOAL_PRESETS,
  formatMinutesDelta,
  formatMinutesReadable,
  type WeeklyProgressSummary,
} from "../lib/progressEngine";
import type { StudyFormat } from "../types/domain";

const FORMAT_BAR_COLORS: Record<StudyFormat, string> = {
  theory: "bg-theory",
  questions: "bg-primary",
  summary: "bg-practice",
  flashcards: "bg-warning",
};

interface FocusWeekDetailsProps {
  summary: WeeklyProgressSummary;
  onChangeDailyGoalMinutes?: (minutes: number) => void;
}

/**
 * Focus-timer analytics (daily bars vs goal, format split), collapsed by default:
 * they stay empty for students who do not use the timer.
 */
export function FocusWeekDetails({
  summary,
  onChangeDailyGoalMinutes,
}: FocusWeekDetailsProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  const maxBarMinutes = Math.max(
    summary.dailyGoalMinutes,
    ...summary.dailyBars.map((b) => b.minutes),
  );
  const goalLineBottomPercent = Math.min(
    100,
    Math.max(0, (summary.dailyGoalMinutes / maxBarMinutes) * 100),
  );
  const hasFocus =
    summary.totalWeekMinutes > 0 || summary.previousWeekMinutes > 0;

  return (
    <section
      aria-label="Tempo de foco"
      className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="w-full text-left p-md lg:px-lg flex items-center justify-between gap-sm rounded-lg hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <span className="flex items-center gap-sm min-w-0">
          <Timer
            className="w-4 h-4 text-primary shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span className="flex flex-col min-w-0">
            <span className="font-title text-title-md text-on-surface">
              Tempo de foco
            </span>
            <span className="font-label text-label-sm text-on-surface-secondary tabular-nums truncate">
              {hasFocus
                ? `${formatMinutesReadable(summary.totalWeekMinutes)} nesta semana · ${formatMinutesDelta(summary.deltaMinutes)}`
                : "Use o timer nos blocos da Grade para ver seu tempo aqui"}
            </span>
          </span>
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 text-on-surface-secondary transition-transform duration-120 ease-out ${
            open ? "rotate-0" : "-rotate-90"
          }`}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence initial={false}>
        {open ? (
          <m.div
            key="focus-details"
            id={panelId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={FADE}
            className="overflow-hidden"
          >
            <div className="mx-md lg:mx-lg pt-md pb-md lg:pb-lg border-t border-outline/60 flex flex-col gap-lg">
              {/* Weekly Consistency Bar Chart */}
              <section
                aria-labelledby="progress-weekly-heading"
                className="flex flex-col gap-md"
              >
                <div className="flex items-center justify-between gap-sm flex-wrap">
                  <div className="flex items-center gap-xs">
                    <BarChart3
                      className="w-4 h-4 text-primary shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <h2
                      id="progress-weekly-heading"
                      className="font-title text-title-md text-on-surface"
                    >
                      Constância semanal
                    </h2>
                  </div>
                  {onChangeDailyGoalMinutes ? (
                    <div
                      role="radiogroup"
                      aria-label="Meta diária de foco"
                      className="inline-flex items-center p-[2px] bg-surface-subtle border border-outline rounded-md gap-[2px]"
                    >
                      {DAILY_FOCUS_GOAL_PRESETS.map((preset) => {
                        const active = summary.dailyGoalMinutes === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => onChangeDailyGoalMinutes(preset)}
                            className={`px-sm py-xxs rounded-sm font-label text-label-sm tabular-nums transition-colors duration-120 ease-out ${
                              active
                                ? "bg-surface-card text-primary shadow-[0_1px_2px_rgba(15,23,42,0.04)] font-semibold"
                                : "text-on-surface-secondary hover:text-on-surface"
                            }`}
                          >
                            {preset}m
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                      Meta {summary.dailyGoalMinutes}min/dia
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-xs pt-xs">
                  <div className="flex items-center justify-end">
                    <span className="inline-flex items-center gap-xs font-label text-[11px] text-primary tabular-nums">
                      <span
                        className="w-3 border-t border-dashed border-primary/70"
                        aria-hidden="true"
                      />
                      <span>Meta {summary.dailyGoalMinutes}m/dia</span>
                    </span>
                  </div>

                  {/* Minute values row above bar track */}
                  <div className="grid grid-cols-7 gap-sm">
                    {summary.dailyBars.map((bar) => (
                      <span
                        key={`val-${bar.dateKey}`}
                        className="text-center font-label text-[11px] text-on-surface-secondary tabular-nums min-h-[16px]"
                      >
                        {bar.minutes > 0 ? `${bar.minutes}m` : ""}
                      </span>
                    ))}
                  </div>

                  {/* Dedicated Bar Track + Aligned Dashed Goal Line */}
                  <div className="relative h-[112px]">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-primary/55 z-10"
                      style={{ bottom: `${goalLineBottomPercent}%` }}
                    />

                    <div className="relative z-0 grid grid-cols-7 gap-sm items-end h-full">
                      {summary.dailyBars.map((bar) => {
                        const pct =
                          bar.minutes > 0
                            ? Math.max(
                                8,
                                Math.round((bar.minutes / maxBarMinutes) * 100),
                              )
                            : 4;
                        const metGoal = bar.minutes >= summary.dailyGoalMinutes;
                        return (
                          <div
                            key={bar.dateKey}
                            className="h-full flex items-end justify-center"
                          >
                            <div className="w-full max-w-[34px] h-full flex items-end justify-center">
                              <div
                                title={`${bar.dayLabel}: ${bar.minutes} min`}
                                className={`w-full rounded-t-sm transition-all duration-200 ${
                                  bar.minutes === 0
                                    ? "bg-surface-subtle border border-outline/60"
                                    : bar.isToday
                                      ? "bg-primary"
                                      : metGoal
                                        ? "bg-practice"
                                        : "bg-primary/55"
                                }`}
                                style={{ height: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Weekday labels row below bar track */}
                  <div className="grid grid-cols-7 gap-sm pt-xxs">
                    {summary.dailyBars.map((bar) => (
                      <span
                        key={`day-${bar.dateKey}`}
                        className={`text-center font-label text-label-sm ${
                          bar.isToday
                            ? "text-primary font-semibold"
                            : "text-on-surface-secondary"
                        }`}
                      >
                        {bar.dayLabel}
                      </span>
                    ))}
                  </div>
                </div>
              </section>

              {/* Study Format Distribution */}
              <section
                aria-labelledby="progress-format-heading"
                className="flex flex-col gap-md"
              >
                <h2
                  id="progress-format-heading"
                  className="font-title text-title-md text-on-surface"
                >
                  Distribuição por formato
                </h2>

                {summary.formatBreakdown.every((item) => item.minutes === 0) ? (
                  <p className="font-body text-body-md text-on-surface-secondary bg-surface-subtle border border-outline rounded-md p-md">
                    Conclua blocos de estudo na sua Grade ou registre minutos de
                    foco para visualizar como seu tempo foi distribuído.
                  </p>
                ) : (
                  <>
                    <div className="w-full h-2.5 bg-surface-subtle rounded-full overflow-hidden flex gap-[2px]">
                      {summary.formatBreakdown.map((item) =>
                        item.percent > 0 ? (
                          <div
                            key={item.format}
                            className={FORMAT_BAR_COLORS[item.format]}
                            style={{ width: `${item.percent}%` }}
                            title={`${item.label}: ${item.percent}%`}
                          />
                        ) : null,
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
                      {summary.formatBreakdown.map((item) => (
                        <div
                          key={item.format}
                          className="bg-surface-subtle border border-outline rounded-md px-md py-sm flex items-center justify-between gap-sm"
                        >
                          <div className="flex items-center gap-xs min-w-0">
                            <span
                              className={`w-2.5 h-2.5 rounded-full shrink-0 ${FORMAT_BAR_COLORS[item.format]}`}
                              aria-hidden="true"
                            />
                            <span className="font-label text-label-md text-on-surface truncate">
                              {item.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-xs shrink-0 tabular-nums">
                            <span className="font-label text-label-sm text-on-surface-secondary">
                              {item.minutes > 0
                                ? formatMinutesReadable(item.minutes)
                                : "0m"}
                            </span>
                            <span className="font-label text-label-sm text-on-surface font-semibold">
                              {item.percent}%
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </section>
            </div>
          </m.div>
        ) : null}
      </AnimatePresence>
    </section>
  );
}
