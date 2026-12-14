import {
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  Flame,
  Sparkles,
} from "lucide-react";
import { formatShortPtDate, parseDateKey } from "../lib/dateUtils";
import { summarizeExamReadiness } from "../lib/examCardSummary";
import {
  computeWeeklyProgress,
  DAILY_FOCUS_GOAL_MINUTES,
  getWeekDatesFromDateKey,
} from "../lib/progressEngine";
import { computeReviewStreak } from "../lib/reviewStreakEngine";
import { summarizeOverallMastery } from "../lib/topicMastery";
import type {
  Exam,
  FreeWindowBlock,
  SpacedReview,
  StudyTopic,
  Subject,
} from "../types/domain";
import { AnimatedNumber } from "./AnimatedNumber";
import { FocusWeekDetails } from "./FocusWeekDetails";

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

const CARD =
  "bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)]";

const WEEKDAY_INITIALS = ["D", "S", "T", "Q", "Q", "S", "S"] as const;

const formatDays = (days: number): string => (days === 1 ? "1 dia" : `${days} dias`);
const formatPercent = (percent: number): string => `${percent}%`;

function streakCaption(current: number, reviewedToday: boolean): string {
  if (current === 0)
    return "Conclua uma revisão hoje para começar uma sequência.";
  if (reviewedToday)
    return "Você revisou hoje. Volte amanhã para manter a sequência.";
  return "Revise hoje para manter a sequência.";
}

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
  const streak = computeReviewStreak(reviews, todayKey);
  const weekStartKey = getWeekDatesFromDateKey(todayKey)[0]!;
  const mastery = summarizeOverallMastery(topics, reviews, weekStartKey);

  return (
    <div className="flex flex-col gap-lg">
      {/* Main metric: review streak */}
      <section
        aria-labelledby="progress-streak-heading"
        className={`${CARD} p-md lg:p-lg flex flex-col gap-md`}
      >
        <div className="flex items-start justify-between gap-md flex-wrap">
          <div className="flex flex-col gap-xs min-w-0">
            <div className="flex items-center gap-xs">
              <Flame
                className="w-4 h-4 text-primary shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h2
                id="progress-streak-heading"
                className="font-label text-label-md text-on-surface-secondary"
              >
                Sequência de revisão
              </h2>
            </div>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums">
              <AnimatedNumber value={streak.current} format={formatDays} />
              <span className="font-body text-body-md text-on-surface-secondary">
                {" "}
                seguidos
              </span>
            </p>
            <p className="font-body text-body-md text-on-surface-secondary">
              {streakCaption(streak.current, streak.reviewedToday)}
            </p>
          </div>
          {streak.best > 0 ? (
            <span className="inline-flex items-center px-sm py-xxs rounded-full bg-surface-subtle border border-outline font-label text-label-sm text-on-surface-secondary tabular-nums">
              Recorde: {streak.best === 1 ? "1 dia" : `${streak.best} dias`}
            </span>
          ) : null}
        </div>

        <ol
          aria-label="Revisões nos últimos 14 dias"
          className="grid gap-xs w-full max-w-[560px]"
          style={{
            gridTemplateColumns: `repeat(${streak.lastDays.length}, minmax(0, 1fr))`,
          }}
        >
          {streak.lastDays.map((day) => {
            const weekday = parseDateKey(day.dateKey).getDay();
            const label = `${formatShortPtDate(day.dateKey)}: ${
              day.reviewedCount === 0
                ? "nenhuma revisão"
                : day.reviewedCount === 1
                  ? "1 revisão"
                  : `${day.reviewedCount} revisões`
            }`;
            return (
              <li
                key={day.dateKey}
                className="flex flex-col items-center gap-xxs"
                title={label}
              >
                <span className="sr-only">{label}</span>
                <span
                  aria-hidden="true"
                  className={`w-full max-w-[22px] aspect-square rounded-sm ${
                    day.reviewedCount > 0
                      ? "bg-primary"
                      : day.isToday
                        ? "border-2 border-dashed border-primary/60"
                        : "bg-surface-subtle border border-outline"
                  }`}
                />
                <span
                  aria-hidden="true"
                  className={`font-label text-[10px] ${
                    day.isToday
                      ? "text-primary font-semibold"
                      : "text-on-surface-secondary"
                  }`}
                >
                  {WEEKDAY_INITIALS[weekday]}
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Supporting KPIs */}
      <section
        aria-label="Indicadores"
        className="grid grid-cols-1 sm:grid-cols-2 gap-md"
      >
        <div className={`${CARD} p-md lg:p-lg flex flex-col gap-xs`}>
          <div className="flex items-center justify-between gap-sm">
            <span className="font-label text-label-md text-on-surface-secondary">
              Temas dominados
            </span>
            <BadgeCheck
              className="w-4 h-4 text-primary shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </div>
          <div className="flex items-baseline justify-between gap-sm flex-wrap">
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">
              {mastery.masteredTopics}
              <span className="font-body text-body-md text-on-surface-secondary">
                {" "}
                de {mastery.totalTopics}
              </span>
            </span>
            <span
              className={`inline-flex items-center px-sm py-xxs rounded-full font-label text-label-sm tabular-nums ${
                mastery.masteredSince > 0
                  ? "bg-primary-container text-on-primary-container"
                  : "bg-surface-subtle text-on-surface-secondary"
              }`}
            >
              {mastery.masteredSince > 0
                ? `+${mastery.masteredSince} nesta semana`
                : "Nenhum nesta semana"}
            </span>
          </div>
          <p className="font-label text-label-sm text-on-surface-secondary">
            Dominado = as 3 revisões feitas, a última com Ok ou Fácil.
          </p>
        </div>

        <div className={`${CARD} p-md lg:p-lg flex flex-col gap-xs`}>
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
              <AnimatedNumber value={summary.reviewsOnTrack.percent} format={formatPercent} />
            </span>
            <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
              {summary.reviewsOnTrack.totalDueCount === 0
                ? "Nenhuma revisão devida até hoje"
                : `${summary.reviewsOnTrack.completedCount}/${summary.reviewsOnTrack.totalDueCount} da semana concluídas`}
            </span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
        {/* Exam readiness */}
        <section
          aria-labelledby="progress-exams-heading"
          className={`lg:col-span-7 ${CARD} p-md lg:p-lg flex flex-col gap-md`}
        >
          <div className="flex items-center justify-between gap-sm">
            <div className="flex items-center gap-xs">
              <CalendarClock
                className="w-4 h-4 text-primary shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h2
                id="progress-exams-heading"
                className="font-title text-title-md text-on-surface"
              >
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
                const status = summarizeExamReadiness(item.readiness);
                const badgeClass =
                  item.urgencyVariant === "warning"
                    ? "bg-warning-container text-warning"
                    : item.urgencyVariant === "theory"
                      ? "bg-theory-container text-theory"
                      : "bg-primary-container text-primary";
                const statusText =
                  status.tone === "warning"
                    ? "text-warning"
                    : status.tone === "success"
                      ? "text-primary"
                      : "text-on-surface-secondary";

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
                          {item.exam.title} ·{" "}
                          {formatShortPtDate(item.exam.examDate)}
                        </p>
                      </button>
                      <span
                        className={`inline-flex items-center px-sm py-xxs rounded-full font-label text-label-sm tabular-nums shrink-0 ${badgeClass}`}
                      >
                        {item.daysLeft === 0 ? "Hoje" : `Em ${item.daysLeft}d`}
                      </span>
                    </div>

                    <div className="flex flex-col gap-xs">
                      <span
                        className={`font-label text-label-sm tabular-nums ${statusText}`}
                      >
                        {status.text}
                      </span>
                      {item.readiness.totalTopics > 0 ? (
                        <div
                          className="w-full h-1.5 bg-surface-card rounded-full overflow-hidden"
                          aria-hidden="true"
                        >
                          <div
                            className={`h-full rounded-full ${status.tone === "warning" ? "bg-warning" : "bg-primary"}`}
                            style={{ width: `${status.percent}%` }}
                          />
                        </div>
                      ) : null}
                    </div>

                    {!isReadOnly && item.daysLeft > 0 ? (
                      <button
                        type="button"
                        onClick={() => onPlanExamPrep(item.exam)}
                        className="w-full min-h-[38px] inline-flex items-center justify-center gap-xs px-md py-xs rounded-md bg-surface-card border border-outline font-label text-label-md text-primary hover:bg-primary-container transition-colors duration-120 ease-out"
                      >
                        <Sparkles
                          className="w-3.5 h-3.5 shrink-0"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>Planejar véspera</span>
                      </button>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Focus-timer details, collapsed */}
        <div className="lg:col-span-5">
          <FocusWeekDetails
            summary={summary}
            onChangeDailyGoalMinutes={onChangeDailyGoalMinutes}
          />
        </div>
      </div>
    </div>
  );
}
