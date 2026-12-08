import { BarChart3, CalendarClock, CheckCircle2, Flame, Sparkles } from "lucide-react";
import { formatShortPtDate } from "../lib/dateUtils";
import {
  computeWeeklyProgress,
  DAILY_FOCUS_GOAL_MINUTES,
  DAILY_FOCUS_GOAL_PRESETS,
  formatMinutesDelta,
  formatMinutesReadable,
} from "../lib/progressEngine";
import type {
  Exam,
  FreeWindowBlock,
  SpacedReview,
  StudyFormat,
  StudyTopic,
  Subject,
} from "../types/domain";

interface StudiesProgressViewProps {
  blocks: FreeWindowBlock[];
  reviews: SpacedReview[];
  exams: Exam[];
  topics: StudyTopic[];
  subjects: Subject[];
  todayKey: string;
  isReadOnly: boolean;
  dailyGoalMinutes?: number;
  onChangeDailyGoalMinutes?: (minutes: number) => void;
  onPlanExamPrep: (exam: Exam) => void;
  onOpenExamModal: (exam: Exam) => void;
}

const FORMAT_BAR_COLORS: Record<StudyFormat, string> = {
  theory: "bg-theory",
  questions: "bg-primary",
  summary: "bg-practice",
  flashcards: "bg-warning",
};

export function StudiesProgressView({
  blocks,
  reviews,
  exams,
  topics,
  subjects,
  todayKey,
  isReadOnly,
  dailyGoalMinutes = DAILY_FOCUS_GOAL_MINUTES,
  onChangeDailyGoalMinutes,
  onPlanExamPrep,
  onOpenExamModal,
}: StudiesProgressViewProps) {
  const summary = computeWeeklyProgress({
    blocks,
    reviews,
    exams,
    topics,
    subjects,
    todayKey,
    dailyGoalMinutes,
  });

  const maxBarMinutes = Math.max(
    summary.dailyGoalMinutes,
    ...summary.dailyBars.map((b) => b.minutes),
  );
  const goalLineBottomPercent = Math.min(
    100,
    Math.max(0, (summary.dailyGoalMinutes / maxBarMinutes) * 100),
  );

  return (
    <div className="flex flex-col gap-lg">
      {/* Top 2 KPI Cards */}
      <section aria-label="Indicadores da semana" className="grid grid-cols-1 sm:grid-cols-2 gap-md">
        <div className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-md lg:p-lg flex flex-col gap-xs">
          <div className="flex items-center justify-between gap-sm">
            <span className="font-label text-label-md text-on-surface-secondary">
              Foco na semana
            </span>
            <Flame className="w-4 h-4 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-sm flex-wrap">
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">
              {formatMinutesReadable(summary.totalWeekMinutes)}
            </span>
            <span
              className={`inline-flex items-center px-sm py-xxs rounded-full font-label text-label-sm tabular-nums ${
                summary.deltaMinutes > 0
                  ? "bg-primary-container text-on-primary-container"
                  : "bg-surface-subtle text-on-surface-secondary"
              }`}
            >
              {formatMinutesDelta(summary.deltaMinutes)}
            </span>
          </div>
        </div>

        <div className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-md lg:p-lg flex flex-col gap-xs">
          <div className="flex items-center justify-between gap-sm">
            <span className="font-label text-label-md text-on-surface-secondary">
              Revisões em dia
            </span>
            <CheckCircle2
              className="w-4 h-4 text-practice shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </div>
          <div className="flex items-baseline justify-between gap-sm flex-wrap">
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">
              {summary.reviewsOnTrack.percent}%
            </span>
            <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
              {summary.reviewsOnTrack.totalDueCount === 0
                ? "Nenhuma revisão devida até hoje"
                : `${summary.reviewsOnTrack.completedCount}/${summary.reviewsOnTrack.totalDueCount} concluídas`}
            </span>
          </div>
        </div>
      </section>

      {/* Main Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
        {/* Left: Weekly Consistency + Format Distribution */}
        <div className="lg:col-span-7 flex flex-col gap-lg">
          {/* Weekly Consistency Bar Chart */}
          <section
            aria-labelledby="progress-weekly-heading"
            className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-md lg:p-lg flex flex-col gap-md"
          >
            <div className="flex items-center justify-between gap-sm flex-wrap">
              <div className="flex items-center gap-xs">
                <BarChart3
                  className="w-4 h-4 text-primary shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <h2 id="progress-weekly-heading" className="font-title text-title-md text-on-surface">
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
                  <span className="w-3 border-t border-dashed border-primary/70" aria-hidden="true" />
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
                      bar.minutes > 0 ? Math.max(8, Math.round((bar.minutes / maxBarMinutes) * 100)) : 4;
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
                      bar.isToday ? "text-primary font-semibold" : "text-on-surface-secondary"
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
            className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-md lg:p-lg flex flex-col gap-md"
          >
            <h2 id="progress-format-heading" className="font-title text-title-md text-on-surface">
              Distribuição por formato
            </h2>

            {summary.formatBreakdown.every((item) => item.minutes === 0) ? (
              <p className="font-body text-body-md text-on-surface-secondary bg-surface-subtle border border-outline rounded-md p-md">
                Conclua blocos de estudo na sua Grade ou registre minutos de foco para visualizar como seu tempo foi distribuído.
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
                          {item.minutes > 0 ? formatMinutesReadable(item.minutes) : "0m"}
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

        {/* Right: Upcoming Exam Readiness + Plano de Véspera CTA */}
        <section
          aria-labelledby="progress-exams-heading"
          className="lg:col-span-5 bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-md lg:p-lg flex flex-col gap-md"
        >
          <div className="flex items-center justify-between gap-sm">
            <div className="flex items-center gap-xs">
              <CalendarClock
                className="w-4 h-4 text-primary shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h2 id="progress-exams-heading" className="font-title text-title-md text-on-surface">
                Preparo para próximas provas
              </h2>
            </div>
            <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
              {summary.examReadiness.length}
            </span>
          </div>

          {summary.examReadiness.length === 0 ? (
            <p className="font-body text-body-md text-on-surface-secondary bg-surface-subtle border border-outline rounded-md p-md">
              Nenhuma prova futura agendada neste período.
            </p>
          ) : (
            <div className="flex flex-col gap-sm">
              {summary.examReadiness.map((item) => {
                const badgeClass =
                  item.urgencyVariant === "warning"
                    ? "bg-warning-container text-warning"
                    : item.urgencyVariant === "theory"
                      ? "bg-theory-container text-theory"
                      : "bg-primary-container text-primary";

                return (
                  <article
                    key={item.exam.id}
                    className="bg-surface-subtle border border-outline rounded-md p-md flex flex-col gap-sm"
                  >
                    <div className="flex items-start justify-between gap-sm">
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => {
                          if (!isReadOnly) onOpenExamModal(item.exam);
                        }}
                        className={`text-left min-w-0 rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                          isReadOnly ? "cursor-default" : "hover:underline"
                        }`}
                      >
                        <h3 className="font-title text-title-md text-on-surface truncate">
                          {item.subjectName}
                        </h3>
                        <p className="font-body text-body-md text-on-surface-secondary truncate">
                          {item.exam.title} · {formatShortPtDate(item.exam.examDate)}
                        </p>
                      </button>

                      <span
                        className={`inline-flex items-center px-sm py-xxs rounded-full font-label text-label-sm tabular-nums shrink-0 ${badgeClass}`}
                      >
                        {item.daysLeft === 0 ? "Hoje" : `Em ${item.daysLeft}d`}
                      </span>
                    </div>

                    <div className="flex flex-col gap-xs">
                      <div className="flex items-center justify-between font-label text-label-sm text-on-surface-secondary tabular-nums">
                        <span>
                          {item.studiedCount}/{item.targetCount} temas estudados
                        </span>
                        <span className="text-on-surface font-semibold">{item.percent}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-surface-card rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full"
                          style={{ width: `${item.percent}%` }}
                        />
                      </div>
                    </div>

                    {!isReadOnly && item.daysLeft > 0 ? (
                      <button
                        type="button"
                        onClick={() => onPlanExamPrep(item.exam)}
                        className="w-full min-h-[38px] inline-flex items-center justify-center gap-xs px-md py-xs rounded-md bg-surface-card border border-outline font-label text-label-md text-primary hover:bg-primary-container transition-colors duration-120 ease-out"
                      >
                        <Sparkles className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span>Planejar véspera</span>
                      </button>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
