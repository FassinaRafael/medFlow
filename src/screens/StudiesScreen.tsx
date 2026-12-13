import { useState } from "react";
import { CalendarPlus, ChevronDown, Plus, ScanLine, Sparkles } from "lucide-react";
import { computeSubjectAttendanceStats } from "../lib/attendanceEngine";
import {
  diffCalendarDays,
  formatShortPtDate,
  getIsoWeekday,
  parseDateKey,
  toDateKey,
} from "../lib/dateUtils";
import {
  computeExamReadiness,
  classifyCompletionTiming,
  getDaysUntilExam,
  getExamUrgencyVariant,
  splitDueReviewsForDate,
  getUpcomingWeekReviews,
  sortUpcomingExams,
} from "../lib/studyEngine";
import type {
  ClassAttendance,
  Exam,
  FreeWindowBlock,
  Semester,
  SpacedReview,
  StudyTopic,
  Subject,
} from "../types/domain";
import { StudiesProgressView } from "../components/StudiesProgressView";

import { AnimatedCheck, SlidingPill } from "../components/MotionPrimitives";
import { AnimatePresence, m } from "motion/react";
import { ReviewRatingPrompt } from "../components/ReviewRatingPrompt";
import type { ReviewRating } from "../lib/studyEngine";
import { FADE } from "../lib/motion";
interface StudiesScreenProps {
  semester: Semester | undefined;
  exams: Exam[];
  reviews: SpacedReview[];
  topics: StudyTopic[];
  subjects: Subject[];
  classAttendance?: ClassAttendance[];
  freeWindowBlocks?: FreeWindowBlock[];
  dailyGoalMinutes?: number;
  onChangeDailyGoalMinutes?: (minutes: number) => void;
  onOpenAddTopic: (defaultSubjectId?: string) => void;
  onOpenExamModal: (exam: Exam | null) => void;
  onOpenSubjectModal: (subject: Subject | null) => void;
  onToggleReview: (reviewId: string) => void;
  /** Reviews just completed in this session that still await a difficulty rating. */
  ratingPromptReviewIds?: ReadonlySet<string>;
  onRateReview?: (reviewId: string, rating: ReviewRating) => void;
  onOpenAttendanceHistory?: (subjectId: string) => void;
  onPlanExamPrep?: (exam: Exam) => void;
  onRescheduleReview?: (reviewId: string, daysOffset: 1 | 3) => Promise<void>;
  onScheduleReviewInWindow?: (review: SpacedReview) => Promise<void>;
  onCreateSemester?: () => void;
  onStartImport?: () => void;
}

export function StudiesScreen({
  semester,
  exams,
  reviews,
  topics,
  subjects,
  classAttendance = [],
  freeWindowBlocks = [],
  dailyGoalMinutes,
  onChangeDailyGoalMinutes,
  onOpenAddTopic,
  onOpenExamModal,
  onOpenSubjectModal,
  onToggleReview,
  ratingPromptReviewIds,
  onRateReview,
  onOpenAttendanceHistory,
  onPlanExamPrep,
  onRescheduleReview,
  onScheduleReviewInWindow,
  onCreateSemester,
  onStartImport,
}: StudiesScreenProps) {
  const [viewMode, setViewMode] = useState<"routine" | "progress">("routine");
  const [busyReviewId, setBusyReviewId] = useState<string | null>(null);
  const todayKey = toDateKey(new Date());
  const hasSemester = Boolean(semester);
  const isReadOnly = semester?.isArchived ?? false;

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const topicMap = new Map(topics.map((t) => [t.id, t]));

  const upcomingExams = sortUpcomingExams(exams, todayKey);
  const [showCompletedToday, setShowCompletedToday] = useState(false);
  const dueSplit = splitDueReviewsForDate(reviews, todayKey);
  const pendingCount = dueSplit.pending.length;
  // Reviews just completed that still await a rating stay in the main list,
  // so the rating prompt is not hidden inside the collapsed group.
  const awaitingRating = dueSplit.completedToday.filter((r) =>
    Boolean(onRateReview && ratingPromptReviewIds?.has(r.id)),
  );
  const todayListReviews = [...dueSplit.pending, ...awaitingRating];
  const completedTodayReviews = dueSplit.completedToday.filter(
    (r) => !awaitingRating.includes(r),
  );
  const upcomingWeekReviews = getUpcomingWeekReviews(reviews, todayKey, 7);
  const upcomingPendingCount = upcomingWeekReviews.filter((r) => r.completedAt === null).length;

  const SHORT_ISO_WEEKDAY = ["", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"] as const;

  const renderCompletionChip = (review: SpacedReview) => {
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
  };

  const renderReviewCard = (review: SpacedReview, mode: "today" | "week" | "done") => {
    const topic = topicMap.get(review.topicId);
    const subject = topic ? subjectMap.get(topic.subjectId) : undefined;
    const isDone = review.completedAt !== null;
    const isOverdue = mode === "today" && !isDone && review.dueDate < todayKey;
    const daysAhead = diffCalendarDays(todayKey, review.dueDate);
    const isoDay = getIsoWeekday(parseDateKey(review.dueDate));
    const dayBadgeLabel =
      daysAhead === 1
        ? "Amanhã"
        : `${SHORT_ISO_WEEKDAY[isoDay] ?? ""} · ${formatShortPtDate(review.dueDate)}`;
    const scheduledBlock = freeWindowBlocks.find((b) => b.reviewId === review.id);

    return (
      <div
        key={review.id}
        className={`border border-outline rounded-lg overflow-hidden flex flex-col ${
          mode === "done"
            ? "bg-surface-subtle/60"
            : "bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
        }`}
      >
        <button
          type="button"
          role="checkbox"
          aria-checked={isDone}
          disabled={isReadOnly}
          aria-label={`Marcar ${topic?.title ?? "revisão"} como revisado`}
          onClick={() => {
            if (!isReadOnly) onToggleReview(review.id);
          }}
          className={`w-full text-left p-md min-h-[52px] flex items-center gap-md transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
            isReadOnly ? "opacity-75 cursor-not-allowed" : "hover:bg-surface-subtle"
          }`}
        >
          <span
            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors duration-120 ease-out ${
              isDone
                ? "border-2 border-primary bg-primary"
                : "border-2 border-outline-dashed bg-surface-card"
            }`}
          >
            <AnimatedCheck checked={isDone} className="w-3 h-3 text-on-primary" strokeWidth={1.75} />
          </span>
          <div className="flex-1 flex flex-col gap-xs min-w-0">
            <h3
              className={`font-body text-body-medium truncate ${
                isDone ? "line-through text-on-surface-secondary" : "text-on-surface"
              }`}
            >
              {topic?.title ?? "Tópico de estudo"}
            </h3>
            <div className="flex flex-wrap items-center gap-sm">
              <span className="font-label text-label-sm text-on-surface-secondary">
                {subject?.name ?? "Disciplina"}
              </span>
              <span className="inline-flex items-center px-sm py-xs rounded-full bg-warning-container text-warning font-label text-label-sm tabular-nums">
                Revisão {review.intervalDays}d
              </span>
              {mode === "week" ? (
                <span className="inline-flex items-center px-sm py-xs rounded-full bg-surface-subtle border border-outline font-label text-label-sm text-on-surface-secondary tabular-nums">
                  {dayBadgeLabel}
                </span>
              ) : null}
              {isOverdue ? (
                <span className="inline-flex items-center px-sm py-xs rounded-full bg-error-container text-error font-label text-label-sm">
                  Atrasada
                </span>
              ) : null}
              {mode !== "week" && isDone ? renderCompletionChip(review) : null}
            </div>
          </div>
        </button>

        <AnimatePresence initial={false}>
        {!isDone && !isReadOnly && (onRescheduleReview || onScheduleReviewInWindow) ? (
          <m.div
            key="review-actions"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={FADE}
            className="overflow-hidden"
          >
          <div className="px-md py-xs bg-surface-subtle/60 border-t border-outline/60 flex items-center justify-between gap-xs flex-wrap">
            {onRescheduleReview ? (
              <div className="flex items-center gap-xs">
                <button
                  type="button"
                  disabled={busyReviewId === review.id}
                  onClick={() => {
                    setBusyReviewId(review.id);
                    void onRescheduleReview(review.id, 1).finally(() =>
                      setBusyReviewId((prev) => (prev === review.id ? null : prev)),
                    );
                  }}
                  className="min-h-[40px] lg:min-h-[30px] px-sm rounded-sm bg-surface-card border border-outline font-label text-label-sm text-on-surface-secondary hover:text-on-surface disabled:opacity-45"
                >
                  +1d
                </button>
                <button
                  type="button"
                  disabled={busyReviewId === review.id}
                  onClick={() => {
                    setBusyReviewId(review.id);
                    void onRescheduleReview(review.id, 3).finally(() =>
                      setBusyReviewId((prev) => (prev === review.id ? null : prev)),
                    );
                  }}
                  className="min-h-[40px] lg:min-h-[30px] px-sm rounded-sm bg-surface-card border border-outline font-label text-label-sm text-on-surface-secondary hover:text-on-surface disabled:opacity-45"
                >
                  +3d
                </button>
              </div>
            ) : (
              <span />
            )}

            {scheduledBlock ? (
              <span className="px-sm py-xxs rounded-full bg-primary-container text-primary font-label text-label-sm tabular-nums">
                Na Grade · {scheduledBlock.dateKey ? `${formatShortPtDate(scheduledBlock.dateKey)} ` : ""}
                {scheduledBlock.startTime}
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
                className="inline-flex items-center gap-xs min-h-[40px] lg:min-h-[30px] px-sm rounded-sm bg-primary-container text-primary font-label text-label-sm hover:opacity-85 disabled:opacity-45"
              >
                <CalendarPlus className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Encaixar na Grade</span>
              </button>
            ) : null}
          </div>
          </m.div>
        ) : null}
        </AnimatePresence>
        <ReviewRatingPrompt
          open={isDone && !isReadOnly && Boolean(onRateReview && ratingPromptReviewIds?.has(review.id))}
          topicTitle={topic?.title ?? "tema"}
          onRate={(rating) => onRateReview?.(review.id, rating)}
        />
      </div>
    );
  };

  return (
    <div className="flex flex-col min-h-screen">
      <header className="px-page-margin pt-xl pb-md lg:px-xl lg:pt-xl lg:pb-lg flex items-center justify-between gap-md">
        <div className="flex flex-col gap-xs">
          <p className="font-label text-label-md text-on-surface-secondary tabular-nums">
            {semester?.shortName ?? "Sem período"}
            {semester ? <span className="hidden lg:inline"> · Turma {semester.code}</span> : null}
          </p>
          <h1 className="font-headline text-headline-lg text-on-surface">
            <span className="lg:hidden">Estudos</span>
            <span className="hidden lg:inline">Estudos e Revisões</span>
          </h1>
        </div>

        {hasSemester && !isReadOnly ? (
          <>
            <button
              type="button"
              onClick={() => onOpenAddTopic()}
              aria-label="Registrar novo tema estudado"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 bg-primary text-on-primary rounded-md shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-opacity duration-120 ease-out hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Plus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onOpenAddTopic()}
              className="hidden lg:inline-flex items-center gap-xs px-page-margin py-sm bg-primary text-on-primary rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Plus className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Novo tema estudado</span>
            </button>
          </>
        ) : null}
      </header>

      <main className="flex-1 overflow-x-clip px-page-margin pb-[calc(6rem+env(safe-area-inset-bottom,0px))] lg:px-xl lg:pb-xl flex flex-col gap-lg">
        {!semester ? (
          <section
            aria-label="Nenhum período cadastrado"
            className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-page-margin lg:p-xl flex flex-col gap-md"
          >
            <div className="flex flex-col gap-xs">
              <h2 className="font-title text-title-md text-on-surface">
                Nenhum período cadastrado para acompanhar estudos
              </h2>
              <p className="font-body text-body-md text-on-surface-secondary max-w-[560px]">
                Crie um período acadêmico ou importe sua grade para gerenciar disciplinas, provas
                e revisões espaçadas.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-sm">
              {onStartImport ? (
                <button
                  type="button"
                  onClick={onStartImport}
                  className="inline-flex items-center gap-xs px-md py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90"
                >
                  <ScanLine className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>Importar grade</span>
                </button>
              ) : null}
              {onCreateSemester ? (
                <button
                  type="button"
                  onClick={onCreateSemester}
                  className="inline-flex items-center gap-xs px-md py-sm min-h-[40px] bg-surface-card text-on-surface border border-outline rounded-md font-label text-body-medium hover:bg-surface-subtle"
                >
                  <Plus className="w-4 h-4 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
                  <span>Criar período</span>
                </button>
              ) : null}
            </div>
          </section>
        ) : (
          <>
        <div
          role="tablist"
          aria-label="Alternar visão de estudos"
          className="grid grid-cols-2 lg:inline-grid lg:self-start p-xs bg-surface-subtle border border-outline rounded-md gap-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "routine"}
            onClick={() => setViewMode("routine")}
            className={`relative isolate py-2 px-md min-h-[40px] rounded-sm font-label text-body-medium transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              viewMode === "routine"
                ? "text-on-surface"
                : "text-on-surface-secondary hover:text-on-surface"
            }`}
          >
            {viewMode === "routine" ? (
              <SlidingPill layoutId="studies-seg-1" className="inset-0 -z-10 rounded-sm bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]" />
            ) : null}
            Rotina
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "progress"}
            onClick={() => setViewMode("progress")}
            className={`relative isolate py-2 px-md min-h-[40px] rounded-sm font-label text-body-medium transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              viewMode === "progress"
                ? "text-on-surface"
                : "text-on-surface-secondary hover:text-on-surface"
            }`}
          >
            {viewMode === "progress" ? (
              <SlidingPill layoutId="studies-seg-1" className="inset-0 -z-10 rounded-sm bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]" />
            ) : null}
            Progresso
          </button>
        </div>

        {viewMode === "progress" ? (
          <StudiesProgressView
            blocks={freeWindowBlocks}
            reviews={reviews}
            exams={exams}
            topics={topics}
            subjects={subjects}
            todayKey={todayKey}
            isReadOnly={isReadOnly}
            dailyGoalMinutes={dailyGoalMinutes}
            onChangeDailyGoalMinutes={onChangeDailyGoalMinutes}
            onPlanExamPrep={(exam) => {
              if (onPlanExamPrep) {
                onPlanExamPrep(exam);
              } else {
                onOpenExamModal(exam);
              }
            }}
            onOpenExamModal={(exam) => onOpenExamModal(exam)}
          />
        ) : (
          <>
        {/* Faixa Superior: Próximas Provas */}
        <section aria-labelledby="section-exams" className="flex flex-col gap-sm">
          <div className="flex items-center justify-between">
            <h2 id="section-exams" className="font-title text-title-md text-on-surface">
              Próximas Provas
            </h2>
            <div className="flex items-center gap-sm">
              <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                {upcomingExams.length} agendadas
              </span>
              {!isReadOnly ? (
                <button
                  type="button"
                  onClick={() => onOpenExamModal(null)}
                  className="inline-flex items-center gap-xs px-sm py-2 min-h-[40px] rounded-md font-label text-label-sm text-primary hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>Prova</span>
                </button>
              ) : null}
            </div>
          </div>

          <div className="flex gap-md overflow-x-auto pb-xs -mx-page-margin px-page-margin no-scrollbar lg:grid lg:grid-cols-3 lg:overflow-visible lg:mx-0 lg:px-0 lg:pb-0 lg:items-stretch">
            {upcomingExams.map((exam) => {
              const daysLeft = getDaysUntilExam(exam.examDate, todayKey);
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
                daysLeft === 0 ? "Hoje" : daysLeft === 1 ? "1 dia" : `${daysLeft} dias`;
              const prepBlocksCount = freeWindowBlocks.filter((b) => b.examId === exam.id).length;
              const readiness = computeExamReadiness(exam, topics, reviews, todayKey);
              const readinessPercent =
                readiness.reviewsBeforeExam > 0
                  ? Math.round((readiness.completedReviewsBeforeExam / readiness.reviewsBeforeExam) * 100)
                  : 0;

              return (
                <article
                  key={exam.id}
                  className="w-[228px] lg:w-auto lg:h-full shrink-0 bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex"
                >
                  <div className={`w-[3px] shrink-0 ${barClass}`} aria-hidden="true" />
                  <div className="p-md flex-1 flex flex-col justify-between gap-sm min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (!isReadOnly) onOpenExamModal(exam);
                      }}
                      className="text-left flex flex-col gap-sm min-w-0 transition-transform duration-120 ease-out active:scale-[0.99] motion-reduce:active:scale-100 hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-sm"
                    >
                      <div className="flex items-center justify-between gap-sm">
                        <span
                          className={`inline-flex items-center px-sm py-xs rounded-full font-label text-label-sm tabular-nums ${pillClass}`}
                        >
                          {daysLabel}
                        </span>
                        <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                          {formatShortPtDate(exam.examDate)}
                          <span className="hidden lg:inline"> • {exam.examTime}</span>
                        </span>
                      </div>
                      <h3 className="font-title text-title-md text-on-surface truncate">
                        {exam.title}
                      </h3>
                      <p className="font-body text-body-md text-on-surface-secondary tabular-nums truncate">
                        <span className="lg:hidden">{exam.examTime} • </span>
                        {exam.room}
                      </p>
                    </button>

                    {readiness.totalTopics > 0 ? (
                      <div className="flex flex-col gap-xxs">
                        <div className="flex items-center justify-between gap-xs font-label text-[11px] tabular-nums">
                          <span className="text-on-surface-secondary">
                            {readiness.reviewsBeforeExam > 0
                              ? `${readiness.completedReviewsBeforeExam}/${readiness.reviewsBeforeExam} revisões feitas`
                              : "Nenhuma revisão até a prova"}
                          </span>
                          {readiness.overdueTopics > 0 ? (
                            <span className="text-warning">
                              {readiness.overdueTopics} atrasado{readiness.overdueTopics === 1 ? "" : "s"}
                            </span>
                          ) : null}
                        </div>
                        <div className="h-1 rounded-full bg-outline overflow-hidden" aria-hidden="true">
                          <div
                            className={`h-full rounded-full ${readiness.overdueTopics > 0 ? "bg-warning" : "bg-primary"}`}
                            style={{ width: `${readinessPercent}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <span className="font-label text-[11px] text-on-surface-secondary">
                        Nenhum tema estudado desta disciplina
                      </span>
                    )}

                    <div className="pt-xs border-t border-outline/60 flex items-center justify-between gap-xs">
                      {prepBlocksCount > 0 ? (
                        <span className="px-xs py-xxs rounded-full bg-primary-container text-primary font-label text-[11px] tabular-nums truncate">
                          {prepBlocksCount} bloco{prepBlocksCount === 1 ? "" : "s"} na Grade
                        </span>
                      ) : (
                        <span className="font-label text-[11px] text-on-surface-secondary truncate">
                          Sem preparo
                        </span>
                      )}

                      {!isReadOnly && onPlanExamPrep && daysLeft > 0 ? (
                        <button
                          type="button"
                          onClick={() => onPlanExamPrep(exam)}
                          className="inline-flex items-center gap-xxs px-xs py-xxs rounded-sm font-label text-label-sm text-primary hover:bg-primary-container shrink-0"
                        >
                          <Sparkles className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span>Planejar</span>
                        </button>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}

            {!isReadOnly ? (
              <button
                type="button"
                onClick={() => onOpenExamModal(null)}
                className="w-[152px] lg:w-auto lg:min-h-[84px] shrink-0 bg-study-window-container border border-dashed border-outline-dashed rounded-lg p-md flex flex-col items-center justify-center gap-xs text-on-surface-secondary transition-colors duration-120 ease-out hover:text-on-surface"
              >
                <Plus className="w-4 h-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
                <span className="font-label text-label-md">Agendar prova</span>
              </button>
            ) : null}
          </div>
        </section>

        {/* Corpo em 2 Colunas no lg: (45% Para Revisar | 55% Disciplinas) */}
        <div className="flex flex-col gap-lg lg:grid lg:grid-cols-[minmax(0,45fr)_minmax(0,55fr)] lg:gap-xl lg:items-start">
          {/* Esquerda: Para Revisar Hoje + Próximas da Semana */}
          <div className="flex flex-col gap-lg min-w-0">
          <section aria-labelledby="section-spaced-review" className="flex flex-col gap-sm min-w-0">
            <div className="flex items-center justify-between">
              <h2 id="section-spaced-review" className="font-title text-title-md text-on-surface">
                Para Revisar Hoje
              </h2>
              <span
                role="status"
                className={`inline-flex items-center justify-center min-w-[20px] h-5 px-xs rounded-full font-label text-label-sm tabular-nums ${
                  pendingCount === 0
                    ? "bg-practice-container text-on-practice-container"
                    : "bg-warning-container text-warning"
                }`}
              >
                {pendingCount}
              </span>
            </div>

            {todayListReviews.length === 0 ? (
              <article className="bg-surface-card border border-outline rounded-lg p-page-margin flex items-center justify-between gap-sm">
                <p className="font-body text-body-md text-on-surface-secondary">
                  {completedTodayReviews.length > 0
                    ? "Tudo revisado por hoje."
                    : "Nenhuma revisão programada para hoje."}
                </p>
                {!isReadOnly ? (
                  <button
                    type="button"
                    onClick={() => onOpenAddTopic()}
                    className="inline-flex items-center px-sm py-2 min-h-[40px] rounded-md font-label text-label-md text-primary shrink-0 hover:bg-primary-container"
                  >
                    Registrar tema
                  </button>
                ) : null}
              </article>
            ) : (
              <div className="flex flex-col gap-sm">
                {todayListReviews.map((review) => renderReviewCard(review, "today"))}
              </div>
            )}

            {completedTodayReviews.length > 0 ? (
              <div className="flex flex-col gap-sm">
                <button
                  type="button"
                  aria-expanded={showCompletedToday}
                  aria-controls="completed-today-reviews"
                  onClick={() => setShowCompletedToday((v) => !v)}
                  className="self-start inline-flex items-center gap-xs min-h-[40px] px-xs -mx-xs rounded-sm font-label text-label-md text-on-surface-secondary hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 transition-transform duration-120 ease-out ${
                      showCompletedToday ? "rotate-0" : "-rotate-90"
                    }`}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="tabular-nums">
                    Concluídas hoje ({completedTodayReviews.length})
                  </span>
                </button>
                <AnimatePresence initial={false}>
                  {showCompletedToday ? (
                    <m.div
                      key="completed-today"
                      id="completed-today-reviews"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={FADE}
                      className="overflow-hidden"
                    >
                      <div className="flex flex-col gap-sm">
                        {completedTodayReviews.map((review) => renderReviewCard(review, "done"))}
                      </div>
                    </m.div>
                  ) : null}
                </AnimatePresence>
              </div>
            ) : null}
          </section>

          {upcomingWeekReviews.length > 0 ? (
            <section aria-labelledby="section-upcoming-week-reviews" className="flex flex-col gap-sm min-w-0">
              <div className="flex items-center justify-between">
                <h2
                  id="section-upcoming-week-reviews"
                  className="font-title text-title-md text-on-surface"
                >
                  Próximas da Semana (7 dias)
                </h2>
                <span
                  role="status"
                  className="inline-flex items-center justify-center min-w-[20px] h-5 px-xs rounded-full bg-surface-subtle border border-outline font-label text-label-sm text-on-surface-secondary tabular-nums"
                >
                  {upcomingPendingCount}
                </span>
              </div>

              <div className="flex flex-col gap-sm">
                {upcomingWeekReviews.map((review) => renderReviewCard(review, "week"))}
              </div>
            </section>
          ) : null}
          </div>

          {/* Direita: Grid de Disciplinas */}
          <section aria-labelledby="section-subjects" className="flex flex-col gap-sm min-w-0">
            <div className="flex items-center justify-between">
              <h2 id="section-subjects" className="font-title text-title-md text-on-surface">
                Disciplinas{semester ? ` · ${semester.shortName}` : ""}
              </h2>
              <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                {subjects.length} ativas
              </span>
            </div>

            <div className="grid grid-cols-2 gap-md items-stretch">
              {subjects.map((subject) => {
                const count = topics.filter((t) => t.subjectId === subject.id).length;
                const pct = Math.min(
                  100,
                  Math.round((count / Math.max(1, subject.targetTopicsCount)) * 100),
                );
                const attStats = computeSubjectAttendanceStats(subject, classAttendance);
                const attBadgeTone =
                  attStats.statusVariant === "error"
                    ? "bg-error-container text-error"
                    : attStats.statusVariant === "warning"
                      ? "bg-warning-container text-warning"
                      : "bg-surface-subtle text-on-surface-secondary";
                return (
                  <div
                    key={subject.id}
                    className="h-full bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-md flex flex-col justify-between gap-md transition-colors duration-120 ease-out hover:bg-surface-subtle"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenSubjectModal(subject)}
                      className="text-left flex flex-col gap-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-sm"
                    >
                      <div className="flex flex-col gap-xs lg:flex-row lg:items-start lg:justify-between">
                        <h3 className="font-title text-title-md text-on-surface line-clamp-2">
                          {subject.name}
                        </h3>
                        <span className="font-label text-label-sm text-on-surface-secondary tabular-nums shrink-0">
                          <span className="lg:hidden">
                            {count}/{subject.targetTopicsCount} temas
                          </span>
                          <span className="hidden lg:inline">
                            {count}/{subject.targetTopicsCount}
                          </span>
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-surface-subtle rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </button>

                    <div className="flex items-center justify-between gap-xs">
                      <button
                        type="button"
                        onClick={() => {
                          if (onOpenAttendanceHistory) {
                            onOpenAttendanceHistory(subject.id);
                          } else {
                            onOpenSubjectModal(subject);
                          }
                        }}
                        className={`inline-flex items-center px-xs py-xxs rounded-full font-label text-label-sm tabular-nums hover:opacity-85 ${attBadgeTone}`}
                      >
                        {attStats.absences}/{attStats.maxAbsences} faltas
                      </button>
                    </div>
                  </div>
                );
              })}

              {!isReadOnly ? (
                <button
                  type="button"
                  onClick={() => onOpenSubjectModal(null)}
                  className="h-full min-h-[88px] lg:col-span-2 lg:min-h-[52px] lg:flex-row bg-study-window-container border border-dashed border-outline-dashed rounded-lg p-md flex flex-col items-center justify-center gap-xs lg:gap-sm text-on-surface-secondary transition-colors duration-120 ease-out hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <Plus className="w-4 h-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
                  <span className="font-label text-label-md lg:text-body-medium">
                    Nova disciplina
                  </span>
                </button>
              ) : null}
            </div>
          </section>
        </div>
          </>
        )}
          </>
        )}
      </main>
    </div>
  );
}
