import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  BellRing,
  BookOpen,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  GraduationCap,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { formatFullPtDate, formatShortPtDate, parseDateKey, toDateKey } from "../lib/dateUtils";
import { buildMonthCalendarGrid } from "../lib/examPrepEngine";
import { isBlockCompletedOnDate, resolveWindowContextForBlock } from "../lib/freeWindowEngine";
import type {
  ClassSession,
  DayOfWeek,
  Exam,
  FreeWindowBlock,
  FreeWindowContext,
  PracticeLocation,
  Semester,
  SpacedReview,
  StudyTopic,
  Subject,
  WeekParity,
} from "../types/domain";

interface MonthlyScheduleViewProps {
  semester: Semester | undefined;
  classes: ClassSession[];
  subjects: Subject[];
  locations: PracticeLocation[];
  exams: Exam[];
  freeWindowBlocks: FreeWindowBlock[];
  reviews?: SpacedReview[];
  topics?: StudyTopic[];
  isReadOnly: boolean;
  onOpenClassDetail: (cls: ClassSession, dateKey: string) => void;
  onOpenExamModal: (exam: Exam) => void;
  onPlanExamPrep: (exam: Exam) => void;
  onOpenWindowPlanner?: (context: FreeWindowContext) => void;
  onJumpToWeekDay?: (dayOfWeek: DayOfWeek, weekParity: WeekParity) => void;
  onToggleReview?: (reviewId: string) => void;
  onScheduleReviewInWindow?: (review: SpacedReview) => Promise<void>;
}

const WEEKDAY_HEADERS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"] as const;

export function MonthlyScheduleView({
  semester,
  classes,
  subjects,
  locations,
  exams,
  freeWindowBlocks,
  reviews = [],
  topics = [],
  isReadOnly,
  onOpenClassDetail,
  onOpenExamModal,
  onPlanExamPrep,
  onOpenWindowPlanner,
  onJumpToWeekDay,
  onToggleReview,
  onScheduleReviewInWindow,
}: MonthlyScheduleViewProps) {
  const todayKey = toDateKey(new Date());
  const todayDate = parseDateKey(todayKey);

  const [cursor, setCursor] = useState(() => ({
    year: todayDate.getFullYear(),
    monthIndex: todayDate.getMonth(),
  }));
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [busyReviewId, setBusyReviewId] = useState<string | null>(null);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const locationMap = useMemo(() => new Map(locations.map((l) => [l.id, l])), [locations]);
  const topicMap = useMemo(() => new Map(topics.map((t) => [t.id, t])), [topics]);

  const grid = useMemo(
    () =>
      buildMonthCalendarGrid({
        year: cursor.year,
        monthIndex: cursor.monthIndex,
        todayKey,
        semester,
        classes,
        exams,
        freeWindowBlocks,
        reviews,
      }),
    [cursor.year, cursor.monthIndex, todayKey, semester, classes, exams, freeWindowBlocks, reviews],
  );

  // Keep selected date inside visible month when navigating across months
  useEffect(() => {
    const visibleDays = grid.weeks.flatMap((w) => w.days);
    if (visibleDays.some((d) => d.dateKey === selectedDateKey)) return;
    const firstInMonth =
      visibleDays.find((d) => d.isToday) ?? visibleDays.find((d) => d.isCurrentMonth);
    if (firstInMonth) {
      setSelectedDateKey(firstInMonth.dateKey);
    }
  }, [grid, selectedDateKey]);

  const selectedDay = useMemo(
    () =>
      grid.weeks.flatMap((w) => w.days).find((d) => d.dateKey === selectedDateKey) ??
      grid.weeks[0]?.days[0],
    [grid, selectedDateKey],
  );

  const handleShiftMonth = (delta: number): void => {
    setCursor((prev) => {
      const next = new Date(prev.year, prev.monthIndex + delta, 1, 12, 0, 0, 0);
      return { year: next.getFullYear(), monthIndex: next.getMonth() };
    });
  };

  const handleGoToday = (): void => {
    setCursor({ year: todayDate.getFullYear(), monthIndex: todayDate.getMonth() });
    setSelectedDateKey(todayKey);
  };

  return (
    <div className="flex flex-col gap-lg">
      {/* Month Bar + Legend */}
      <section
        aria-label="Navegação mensal"
        className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-md lg:p-lg flex flex-col gap-md"
      >
        <div className="flex items-center justify-between gap-sm flex-wrap">
          <div className="flex items-center gap-xs">
            <button
              type="button"
              onClick={() => handleShiftMonth(-1)}
              aria-label="Mês anterior"
              className="w-9 h-9 inline-flex items-center justify-center rounded-md bg-surface-subtle border border-outline text-on-surface hover:bg-surface-card"
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <h2 className="font-title text-title-md text-on-surface min-w-[145px] text-center">
              {grid.monthTitle}
            </h2>
            <button
              type="button"
              onClick={() => handleShiftMonth(1)}
              aria-label="Próximo mês"
              className="w-9 h-9 inline-flex items-center justify-center rounded-md bg-surface-subtle border border-outline text-on-surface hover:bg-surface-card"
            >
              <ChevronRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-sm flex-wrap">
            <div className="flex flex-wrap items-center gap-md text-label-sm font-label text-on-surface-secondary">
              <span className="inline-flex items-center gap-xs">
                <span className="w-2 h-2 rounded-full bg-warning" aria-hidden="true" />
                Provas
              </span>
              <span className="inline-flex items-center gap-xs">
                <span className="w-2 h-2 rounded-full bg-practice" aria-hidden="true" />
                Práticas
              </span>
              <span className="inline-flex items-center gap-xs">
                <span className="w-2 h-2 rounded-full bg-theory" aria-hidden="true" />
                Teóricas
              </span>
              <span className="inline-flex items-center gap-xs">
                <span className="w-2 h-2 rounded-full border-2 border-warning bg-warning-container" aria-hidden="true" />
                Revisões
              </span>
              <span className="inline-flex items-center gap-xs">
                <span className="w-2 h-2 rounded-full bg-primary" aria-hidden="true" />
                Estudo
              </span>
            </div>

            <button
              type="button"
              onClick={handleGoToday}
              className="px-sm py-xs min-h-[34px] rounded-md bg-surface-subtle border border-outline font-label text-label-sm text-on-surface hover:bg-surface-card"
            >
              Hoje
            </button>
          </div>
        </div>

        {/* Calendar Grid */}
        <div className="flex flex-col gap-xs">
          {/* Header Row */}
          <div className="grid grid-cols-[42px_repeat(7,minmax(0,1fr))] lg:grid-cols-[54px_repeat(7,minmax(0,1fr))] gap-1">
            <span className="text-center font-label text-[11px] text-on-surface-secondary py-xs">
              Ciclo
            </span>
            {WEEKDAY_HEADERS.map((label) => (
              <span
                key={label}
                className="text-center font-label text-label-sm text-on-surface-secondary py-xs"
              >
                {label}
              </span>
            ))}
          </div>

          {/* Week Rows */}
          <div className="flex flex-col gap-1">
            {grid.weeks.map((week) => (
              <div
                key={week.mondayKey}
                className="grid grid-cols-[42px_repeat(7,minmax(0,1fr))] lg:grid-cols-[54px_repeat(7,minmax(0,1fr))] gap-1 items-stretch"
              >
                <div className="flex items-center justify-center rounded-sm bg-surface-subtle border border-outline/60 px-xxs">
                  <span className="font-label text-[10px] lg:text-label-sm text-on-surface-secondary uppercase tracking-tight">
                    {week.weekParity === "week_a" ? "Sem A" : "Sem B"}
                  </span>
                </div>

                {week.days.map((day) => {
                  const isSelected = selectedDay?.dateKey === day.dateKey;
                  const hasExam = day.exams.length > 0;
                  const hasPractice = day.practiceClasses.length > 0;
                  const hasTheory = day.theoryClasses.length > 0;
                  const hasReviews = day.reviews.length > 0;
                  const hasBlocks = day.plannedBlocks.length > 0;

                  const firstPractice = day.practiceClasses[0];
                  const firstTheory = day.theoryClasses[0];

                  return (
                    <button
                      key={day.dateKey}
                      type="button"
                      onClick={() => setSelectedDateKey(day.dateKey)}
                      aria-pressed={isSelected}
                      className={`min-h-[54px] lg:min-h-[86px] p-1 lg:p-xs rounded-md border text-left flex flex-col justify-between transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                        isSelected
                          ? "border-primary bg-primary-container/25"
                          : day.isToday
                            ? "border-primary/60 bg-surface-subtle"
                            : "border-outline/70 bg-surface-card hover:bg-surface-subtle"
                      } ${day.isCurrentMonth ? "" : "opacity-45"}`}
                    >
                      <div className="flex items-center justify-between gap-xxs">
                        <span
                          className={`font-label text-label-sm tabular-nums ${
                            day.isToday
                              ? "inline-flex items-center justify-center w-5 h-5 rounded-full bg-primary text-on-primary text-[11px]"
                              : "text-on-surface"
                          }`}
                        >
                          {day.dayNumber}
                        </span>
                      </div>

                      {/* Mobile Dots */}
                      <div className="lg:hidden flex items-center justify-center gap-[3px] min-h-[10px]">
                        {hasExam ? (
                          <span className="w-1.5 h-1.5 rounded-full bg-warning" aria-hidden="true" />
                        ) : null}
                        {hasPractice ? (
                          <span className="w-1.5 h-1.5 rounded-full bg-practice" aria-hidden="true" />
                        ) : null}
                        {hasTheory ? (
                          <span className="w-1.5 h-1.5 rounded-full bg-theory" aria-hidden="true" />
                        ) : null}
                        {hasReviews ? (
                          <span
                            className="w-1.5 h-1.5 rounded-full border border-warning bg-warning-container"
                            aria-hidden="true"
                          />
                        ) : null}
                        {hasBlocks ? (
                          <span className="w-1.5 h-1.5 rounded-full bg-primary" aria-hidden="true" />
                        ) : null}
                      </div>

                      {/* Desktop Mini-Pills */}
                      <div className="hidden lg:flex flex-col gap-[2px] min-w-0">
                        {day.exams.slice(0, 1).map((ex) => {
                          const sub = subjectMap.get(ex.subjectId);
                          return (
                            <span
                              key={ex.id}
                              className="px-1 py-[1px] rounded-sm bg-warning-container text-warning font-label text-[10px] truncate"
                            >
                              {sub ? `${sub.name.split(" ")[0]} · ${ex.title}` : ex.title}
                            </span>
                          );
                        })}
                        {firstPractice ? (
                          <span className="px-1 py-[1px] rounded-sm bg-practice-container text-on-practice-container font-label text-[10px] truncate tabular-nums">
                            {subjectMap.get(firstPractice.subjectId)?.name ?? "Prática"}
                            {day.practiceClasses.length > 1
                              ? ` +${day.practiceClasses.length - 1}`
                              : ""}
                          </span>
                        ) : null}
                        {firstTheory ? (
                          <span className="px-1 py-[1px] rounded-sm bg-theory-container text-theory font-label text-[10px] truncate tabular-nums">
                            {subjectMap.get(firstTheory.subjectId)?.name ?? "Teórica"}
                            {day.theoryClasses.length > 1 ? ` +${day.theoryClasses.length - 1}` : ""}
                          </span>
                        ) : null}
                        {hasReviews ? (
                          <span className="px-1 py-[1px] rounded-sm bg-warning-container/60 border border-warning/30 text-warning font-label text-[10px] truncate tabular-nums">
                            {day.reviews.length} rev.
                          </span>
                        ) : null}
                        {hasBlocks ? (
                          <span className="px-1 py-[1px] rounded-sm bg-primary-container text-primary font-label text-[10px] truncate tabular-nums">
                            {day.plannedBlocks.length} estudo{day.plannedBlocks.length === 1 ? "" : "s"}
                          </span>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Selected Day Agenda Details */}
      {selectedDay ? (
        <section
          aria-labelledby="selected-day-heading"
          className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-md lg:p-lg flex flex-col gap-md"
        >
          <div className="flex items-center justify-between gap-sm flex-wrap">
            <div className="flex items-center gap-xs">
              <CalendarDays
                className="w-4 h-4 text-primary shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h3 id="selected-day-heading" className="font-title text-title-md text-on-surface">
                {formatFullPtDate(parseDateKey(selectedDay.dateKey))}
              </h3>
            </div>
            <div className="flex items-center gap-xs flex-wrap">
              <span className="px-sm py-xxs rounded-full bg-surface-subtle border border-outline font-label text-label-sm text-on-surface-secondary">
                {selectedDay.weekParity === "week_a" ? "Semana A" : "Semana B"}
              </span>
              {selectedDay.dayOfWeek <= 5 && onJumpToWeekDay ? (
                <button
                  type="button"
                  onClick={() =>
                    onJumpToWeekDay(selectedDay.dayOfWeek as DayOfWeek, selectedDay.weekParity)
                  }
                  className="inline-flex items-center gap-xs px-sm py-xs min-h-[34px] rounded-md bg-surface-subtle border border-outline font-label text-label-sm text-primary hover:bg-primary-container transition-colors"
                >
                  <span>Abrir na Grade Semanal</span>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>

          {selectedDay.exams.length === 0 &&
          selectedDay.classes.length === 0 &&
          selectedDay.reviews.length === 0 &&
          selectedDay.plannedBlocks.length === 0 ? (
            <p className="font-body text-body-md text-on-surface-secondary bg-surface-subtle border border-outline rounded-md p-md">
              Nenhuma aula, prova, revisão ou bloco planejado para esta data.
            </p>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-sm">
              {/* Exams */}
              {selectedDay.exams.map((exam) => {
                const sub = subjectMap.get(exam.subjectId);
                return (
                  <div
                    key={exam.id}
                    className="min-w-0 bg-warning-container/45 border border-warning/30 rounded-md p-md flex flex-col gap-sm"
                  >
                    <div className="flex items-start justify-between gap-sm">
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => {
                          if (!isReadOnly) onOpenExamModal(exam);
                        }}
                        className={`text-left min-w-0 ${isReadOnly ? "cursor-default" : "hover:underline"}`}
                      >
                        <div className="flex items-center gap-xs text-warning mb-xxs">
                          <GraduationCap className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span className="font-label text-label-sm uppercase">Prova agendada</span>
                        </div>
                        <p className="font-title text-title-md text-on-surface truncate">
                          {sub?.name ?? "Disciplina"} — {exam.title}
                        </p>
                        <p className="font-body text-body-md text-on-surface-secondary tabular-nums">
                          {exam.examTime} · {exam.room}
                        </p>
                      </button>

                      {!isReadOnly && selectedDay.dateKey > todayKey ? (
                        <button
                          type="button"
                          onClick={() => onPlanExamPrep(exam)}
                          className="inline-flex items-center gap-xs px-sm py-xs min-h-[36px] rounded-md bg-surface-card border border-outline font-label text-label-sm text-primary hover:bg-primary-container shrink-0"
                        >
                          <Sparkles className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span>Planejar véspera</span>
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}

              {/* Classes */}
              {selectedDay.classes.map((cls) => {
                const sub = subjectMap.get(cls.subjectId);
                const loc = cls.locationId ? locationMap.get(cls.locationId) : undefined;
                const isPractice = cls.classType === "practice";
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => onOpenClassDetail(cls, selectedDay.dateKey)}
                    className="min-w-0 text-left bg-surface-subtle border border-outline rounded-md p-md flex flex-col gap-xs hover:bg-surface-card transition-colors duration-120 ease-out"
                  >
                    <div className="flex items-center justify-between gap-sm">
                      <span
                        className={`inline-flex items-center gap-xs font-label text-label-sm ${
                          isPractice ? "text-on-practice-container" : "text-theory"
                        }`}
                      >
                        <Stethoscope className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        {isPractice
                          ? cls.frequency === "weekly"
                            ? "Prática semanal"
                            : "Prática quinzenal"
                          : "Aula teórica"}
                      </span>
                      <span className="inline-flex items-center gap-xxs font-label text-label-sm text-on-surface-secondary tabular-nums">
                        <Clock className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                        {cls.startTime}–{cls.endTime}
                      </span>
                    </div>
                    <p className="font-title text-title-md text-on-surface truncate">
                      {sub?.name ?? "Disciplina"}
                    </p>
                    <p className="font-body text-body-md text-on-surface-secondary truncate">
                      {loc?.name ?? cls.roomOrObs}
                    </p>
                  </button>
                );
              })}

              {/* Spaced Reviews */}
              {selectedDay.reviews.map((review) => {
                const topic = topicMap.get(review.topicId);
                const sub = topic ? subjectMap.get(topic.subjectId) : undefined;
                const isDone = review.completedAt !== null;
                const scheduledBlock = freeWindowBlocks.find((b) => b.reviewId === review.id);

                return (
                  <div
                    key={review.id}
                    className="min-w-0 bg-warning-container/25 border border-warning/30 rounded-md p-md flex flex-col gap-xs"
                  >
                    <div className="flex items-start justify-between gap-sm">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isDone}
                        disabled={isReadOnly || !onToggleReview}
                        onClick={() => {
                          if (!isReadOnly && onToggleReview) onToggleReview(review.id);
                        }}
                        className={`text-left flex items-start gap-sm min-w-0 flex-1 ${
                          isReadOnly || !onToggleReview ? "cursor-default" : "hover:opacity-85"
                        }`}
                      >
                        <span
                          className={`mt-0.5 w-4 h-4 rounded-full flex items-center justify-center shrink-0 border-2 ${
                            isDone
                              ? "border-primary bg-primary"
                              : "border-warning bg-surface-card"
                          }`}
                        >
                          {isDone ? (
                            <Check className="w-2.5 h-2.5 text-on-primary" strokeWidth={2} aria-hidden="true" />
                          ) : null}
                        </span>
                        <div className="flex flex-col gap-xxs min-w-0">
                          <span className="inline-flex items-center gap-xs font-label text-label-sm text-warning">
                            <BellRing className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                            <span>Revisão D+{review.intervalDays}</span>
                          </span>
                          <p
                            className={`font-title text-title-md truncate ${
                              isDone ? "line-through text-on-surface-secondary" : "text-on-surface"
                            }`}
                          >
                            {topic?.title ?? "Tema de estudo"}
                          </p>
                          <p className="font-body text-body-md text-on-surface-secondary truncate">
                            {sub?.name ?? "Disciplina"}
                          </p>
                        </div>
                      </button>

                      {!isDone && !isReadOnly ? (
                        scheduledBlock ? (
                          <span className="shrink-0 px-xs py-xxs rounded-full bg-primary-container text-primary font-label text-[11px] tabular-nums">
                            Na Grade · {formatShortPtDate(scheduledBlock.dateKey ?? selectedDay.dateKey)}
                          </span>
                        ) : onScheduleReviewInWindow ? (
                          <button
                            type="button"
                            disabled={busyReviewId === review.id}
                            onClick={() => {
                              setBusyReviewId(review.id);
                              void onScheduleReviewInWindow(review).finally(() =>
                                setBusyReviewId((prev) => (prev === review.id ? null : prev)),
                              );
                            }}
                            className="shrink-0 inline-flex items-center gap-xs px-sm py-xs min-h-[34px] rounded-md bg-surface-card border border-outline font-label text-label-sm text-primary hover:bg-primary-container disabled:opacity-45"
                          >
                            <CalendarPlus className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                            <span>Encaixar</span>
                          </button>
                        ) : null
                      ) : null}
                    </div>
                  </div>
                );
              })}

              {/* Planned Free Window Study Blocks */}
              {selectedDay.plannedBlocks.map((block) => {
                const sub = block.subjectId ? subjectMap.get(block.subjectId) : undefined;
                const isDone = isBlockCompletedOnDate(block, selectedDay.dateKey);
                return (
                  <button
                    key={block.id}
                    type="button"
                    onClick={() => {
                      if (!onOpenWindowPlanner) return;
                      onOpenWindowPlanner(
                        resolveWindowContextForBlock({
                          block,
                          classes,
                          dateKey: selectedDay.dateKey,
                          weekParity: selectedDay.weekParity,
                          initialMode: "plan",
                        }),
                      );
                    }}
                    className="min-w-0 text-left bg-primary-container/25 border border-primary/25 rounded-md p-md flex flex-col gap-xs hover:bg-primary-container/40 transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    <div className="flex items-center justify-between gap-sm">
                      <span className="inline-flex items-center gap-xs font-label text-label-sm text-primary">
                        {isDone ? (
                          <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                        ) : (
                          <BookOpen className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        )}
                        {isDone ? "Bloco concluído" : "Bloco planejado"}
                      </span>
                      <div className="flex items-center gap-xxs text-on-surface-secondary">
                        <span className="font-label text-label-sm tabular-nums">
                          {block.startTime}–{block.endTime}
                        </span>
                        {onOpenWindowPlanner ? (
                          <ChevronRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        ) : null}
                      </div>
                    </div>
                    <p
                      className={`font-title text-title-md truncate ${
                        isDone ? "line-through text-on-surface-secondary" : "text-on-surface"
                      }`}
                    >
                      {block.title}
                    </p>
                    {sub ? (
                      <p className="font-body text-body-md text-on-surface-secondary truncate">
                        {sub.name}
                      </p>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
