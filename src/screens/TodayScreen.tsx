import { useState, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  BellRing,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Cloud,
  ListChecks,
  LogIn,
  Navigation,
  Play,
  Plus,
  RotateCcw,
  ScanLine,
  User,
  X,
  XCircle,
} from "lucide-react";
import type { User as AuthUser } from "@supabase/supabase-js";
import { FreeBlockCategoryIcon } from "../components/FreeWindowPlannerSheet";
import {
  computeSubjectAttendanceStats,
  describeAbsenceAllowance,
  getAttendanceForOccurrence,
} from "../lib/attendanceEngine";
import type { CloudSyncState } from "../lib/cloudSync";
import {
  getClassBadgeClasses,
  getClassCardClasses,
  isFortnightlyClass,
} from "../lib/classCardStyles";
import {
  addDays,
  formatCompactDuration,
  formatFullPtDate,
  getIsoWeekday,
  getWeekdayMediumName,
  timeToMinutes,
  toDateKey,
} from "../lib/dateUtils";
import {
  computeEnrichedDayTimeline,
  computeWindowOccupancy,
  formatMinutesBrief,
  getBlocksForWindow,
  isBlockCompletedOnDate,
} from "../lib/freeWindowEngine";
import {
  findNextPractice,
  getClassesForDay,
  invertWeekParity,
} from "../lib/scheduleEngine";
import type {
  ChecklistState,
  ClassAttendance,
  ClassSession,
  DayOfWeek,
  FreeWindowBlock,
  FreeWindowContext,
  PracticeLocation,
  Semester,
  SpacedReview,
  StudyTopic,
  Subject,
  WeekParity,
} from "../types/domain";

import { AnimatedCheck, SlidingPill } from "../components/MotionPrimitives";
import { AnimatePresence, m } from "motion/react";
import { ReviewRatingPrompt } from "../components/ReviewRatingPrompt";
import { DemoModeBanner } from "../components/DemoModeBanner";
import type { ReviewRating } from "../lib/studyEngine";
import { FADE, SPRING_SNAPPY } from "../lib/motion";
import { TodayDigestBanner } from "../components/TodayDigestBanner";
import type { DailyDigest } from "../lib/reminderEngine";
interface TodayScreenProps {
  semester: Semester | undefined;
  isReadOnly?: boolean;
  weekParity: WeekParity;
  onToggleWeekParity: () => void;
  onSelectWeekParity: (parity: WeekParity) => void;
  classes: ClassSession[];
  subjects: Subject[];
  locations: PracticeLocation[];
  checklistStates: ChecklistState[];
  classAttendance?: ClassAttendance[];
  dueReviews: SpacedReview[];
  /** Exams close by, absence limits and overdue reviews (see `buildDailyDigest`). */
  dailyDigest?: DailyDigest;
  topics: StudyTopic[];
  freeWindowBlocks: FreeWindowBlock[];
  pendingReviewsCount: number;
  selectedClassId: string | null;
  previewMondayOnWeekend: boolean;
  onTogglePreviewMonday: () => void;
  onOpenClassDetail: (cls: ClassSession, dateKey: string) => void;
  onToggleChecklistItem: (classId: string, dateKey: string, item: string) => void;
  onToggleReview: (reviewId: string) => void;
  /** Reviews just completed in this session that still await a difficulty rating. */
  ratingPromptReviewIds?: ReadonlySet<string>;
  onRateReview?: (reviewId: string, rating: ReviewRating) => void;
  onRescheduleReview?: (reviewId: string, daysOffset: 1 | 3) => Promise<void>;
  onScheduleReviewInWindow?: (review: SpacedReview) => Promise<void>;
  onToggleFreeBlockCompleted: (blockId: string, dateKey: string) => void;
  onOpenWindowPlanner: (context: FreeWindowContext) => void;
  onNavigateToStudies: () => void;
  onNavigateToSettings: () => void;
  onStartImport: () => void;
  onCreateSemester: () => void;
  onLoadP6ATemplate: () => Promise<void>;
  /** The selected period is the demo seed (P6 A). */
  isDemo?: boolean;
  /** "Primeiros passos" card, rendered by App when it applies. */
  gettingStartedSlot?: ReactNode;
  user: AuthUser | null;
  syncState: CloudSyncState;
  onOpenAuth: () => void;
}

function inferShiftLabel(startTime: string): "MANHÃ" | "TARDE" | "NOITE" {
  const mins = timeToMinutes(startTime);
  if (mins < timeToMinutes("12:00")) return "MANHÃ";
  if (mins < timeToMinutes("18:00")) return "TARDE";
  return "NOITE";
}

const SYNC_BANNER_DISMISSED_KEY = "medflow_sync_banner_dismissed_v1";

export function TodayScreen({
  semester,
  isReadOnly = false,
  weekParity,
  onToggleWeekParity,
  onSelectWeekParity,
  classes,
  subjects,
  locations,
  checklistStates,
  classAttendance = [],
  dueReviews,
  dailyDigest,
  topics,
  freeWindowBlocks,
  pendingReviewsCount,
  selectedClassId,
  previewMondayOnWeekend,
  onTogglePreviewMonday,
  onOpenClassDetail,
  onToggleChecklistItem,
  onToggleReview,
  ratingPromptReviewIds,
  onRateReview,
  onRescheduleReview,
  onScheduleReviewInWindow,
  onToggleFreeBlockCompleted,
  onOpenWindowPlanner,
  onNavigateToStudies,
  onNavigateToSettings,
  onStartImport,
  onCreateSemester,
  onLoadP6ATemplate,
  isDemo = false,
  gettingStartedSlot = null,
  user,
  syncState: _syncState,
  onOpenAuth,
}: TodayScreenProps) {
  const [busyReviewId, setBusyReviewId] = useState<string | null>(null);
  const [syncBannerDismissed, setSyncBannerDismissed] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(SYNC_BANNER_DISMISSED_KEY) === "1";
    } catch {
      return false;
    }
  });

  function handleDismissSyncBanner() {
    setSyncBannerDismissed(true);
    try {
      window.sessionStorage.setItem(SYNC_BANNER_DISMISSED_KEY, "1");
    } catch {
      // Ignore storage failures in private browsing modes
    }
  }

  const now = new Date();
  const todayKey = toDateKey(now);
  const isoWeekday = getIsoWeekday(now);
  const isWeekend = isoWeekday > 5;
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const locationMap = new Map(locations.map((l) => [l.id, l]));
  const topicMap = new Map(topics.map((t) => [t.id, t]));

  const nextPractice = findNextPractice(
    classes,
    isoWeekday,
    isWeekend ? 0 : currentMinutes,
    weekParity,
  );

  const effectiveDay: DayOfWeek | null = isWeekend
    ? previewMondayOnWeekend
      ? 1
      : null
    : (isoWeekday as DayOfWeek);

  const effectiveParity: WeekParity =
    isWeekend && previewMondayOnWeekend ? invertWeekParity(weekParity) : weekParity;

  const dayClasses = effectiveDay
    ? getClassesForDay(classes, effectiveDay, effectiveParity)
    : [];
  const hasAnyNightClass = ([1, 2, 3, 4, 5] as DayOfWeek[]).some((d) =>
    getClassesForDay(classes, d, effectiveParity).some(
      (c) => timeToMinutes(c.startTime) >= timeToMinutes("18:00"),
    ),
  );
  const fullTimeline = effectiveDay
    ? computeEnrichedDayTimeline(dayClasses, hasAnyNightClass)
    : [];
  const mobileTimeline = fullTimeline.filter((block) => {
    if (
      block.kind === "class" &&
      nextPractice &&
      nextPractice.isToday &&
      block.classSession?.id === nextPractice.classSession.id
    ) {
      return false;
    }
    return true;
  });

  const nextPracticeSubject = nextPractice
    ? subjectMap.get(nextPractice.classSession.subjectId)
    : undefined;
  const nextPracticeLocation =
    nextPractice && nextPractice.classSession.locationId
      ? locationMap.get(nextPractice.classSession.locationId)
      : undefined;

  const nextPracticeDateKey = nextPractice
    ? addDays(todayKey, nextPractice.daysAhead)
    : todayKey;
  const timelineDateKey =
    isWeekend && previewMondayOnWeekend ? addDays(todayKey, 8 - isoWeekday) : todayKey;

  const nextChecklistItems = nextPracticeLocation?.defaultChecklist ?? [];
  const nextChecklistTotal = nextChecklistItems.length;
  const nextChecklistState = nextPractice
    ? checklistStates.find(
        (c) => c.classId === nextPractice.classSession.id && c.dateKey === nextPracticeDateKey,
      )
    : undefined;
  const nextCheckedSet = new Set(nextChecklistState?.checkedItems ?? []);
  const nextChecklistChecked = nextChecklistItems.filter((item) => nextCheckedSet.has(item)).length;
  const isNextPracticeFortnightly = nextPractice
    ? isFortnightlyClass(nextPractice.classSession.frequency)
    : false;

  const renderAttendanceBadges = (
    cls: ClassSession,
    subject: Subject | undefined,
    dateKey: string,
  ) => {
    const attStatus = getAttendanceForOccurrence(classAttendance, cls.id, dateKey);
    const attStats = subject ? computeSubjectAttendanceStats(subject, classAttendance) : undefined;
    // Neutral allowance only matters before attendance is marked; risk badges always show.
    const showAllowance = Boolean(
      attStats && (attStats.statusVariant !== "neutral" || attStatus === null),
    );
    if (!attStatus && !showAllowance) return null;

    return (
      <div className="flex flex-wrap items-center gap-xs pt-xxs">
        {attStatus === "present" ? (
          <span className="inline-flex items-center gap-xs px-xs py-xxs rounded-full bg-primary-container text-on-primary-container font-label text-label-sm">
            <CheckCircle2 className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Presente</span>
          </span>
        ) : null}
        {attStatus === "absent" ? (
          <span className="inline-flex items-center gap-xs px-xs py-xxs rounded-full bg-error-container text-error font-label text-label-sm">
            <XCircle className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Falta</span>
          </span>
        ) : null}
        {attStats && showAllowance ? (
          <span
            title={`${attStats.absences} de ${attStats.maxAbsences} faltas usadas`}
            className={`inline-flex items-center gap-xs px-xs py-xxs rounded-full font-label text-label-sm tabular-nums ${
              attStats.statusVariant === "error"
                ? "bg-error-container text-error"
                : attStats.statusVariant === "warning"
                  ? "bg-warning-container text-warning"
                  : "bg-surface-subtle text-on-surface-secondary"
            }`}
          >
            {attStats.statusVariant !== "neutral" ? (
              <AlertTriangle className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            ) : null}
            <span>{describeAbsenceAllowance(attStats)}</span>
          </span>
        ) : null}
      </div>
    );
  };

  return (
    <div className="flex flex-col min-h-screen">
      <header className="px-page-margin pt-xl pb-md lg:px-xl lg:pt-xl lg:pb-lg flex items-end justify-between gap-md">
        <div className="flex flex-col gap-xs min-w-0">
          <p className="font-label text-label-md text-on-surface-secondary tabular-nums">
            {formatFullPtDate(now)}
            {semester ? (
              <span className="hidden lg:inline">
                {" "}
                · Turma {semester.code} · {semester.subgroup}
              </span>
            ) : null}
          </p>
          <h1 className="font-headline text-headline-lg text-on-surface">Hoje</h1>
        </div>

        {/* Mobile: entrar (se visitante) + pílula Semana A/B */}
        <div className="lg:hidden flex items-center gap-xs shrink-0">
          {!user ? (
            <button
              type="button"
              onClick={onOpenAuth}
              aria-label="Entrar ou criar conta para sincronizar"
              className="inline-flex items-center gap-xs px-sm py-2 min-h-[40px] rounded-full bg-primary-container border border-primary/25 text-on-primary-container font-label text-label-sm transition-opacity duration-120 ease-out hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Entrar</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={onToggleWeekParity}
            aria-label="Alternar semana quinzenal"
            className="inline-flex items-center gap-xs px-md py-2 min-h-[40px] rounded-full bg-surface-card border border-outline shadow-[0_1px_2px_rgba(15,23,42,0.04)] text-on-surface-secondary transition-colors duration-120 ease-out hover:bg-surface-subtle hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <m.span
              key={weekParity}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={FADE}
              className="font-label text-label-sm"
            >
              {weekParity === "week_a" ? "Semana A" : "Semana B"}
            </m.span>
            <m.span
              className="inline-flex"
              initial={false}
              animate={{ rotate: weekParity === "week_a" ? 0 : 180 }}
              transition={SPRING_SNAPPY}
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-primary" strokeWidth={1.75} aria-hidden="true" />
            </m.span>
          </button>
        </div>

        {/* iPad / Desktop: Segmented Control */}
        <div
          role="tablist"
          aria-label="Alternar semana quinzenal"
          className="hidden lg:inline-flex p-xs bg-surface-subtle border border-outline rounded-md gap-xs shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={weekParity === "week_a"}
            onClick={() => onSelectWeekParity("week_a")}
            className={`relative isolate px-md py-xs rounded-sm font-label text-body-medium transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              weekParity === "week_a"
                ? "text-on-surface"
                : "text-on-surface-secondary hover:text-on-surface"
            }`}
          >
            {weekParity === "week_a" ? (
              <SlidingPill layoutId="today-seg-1" className="inset-0 -z-10 rounded-sm bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]" />
            ) : null}
            Semana A
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={weekParity === "week_b"}
            onClick={() => onSelectWeekParity("week_b")}
            className={`relative isolate px-md py-xs rounded-sm font-label text-body-medium transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              weekParity === "week_b"
                ? "text-on-surface"
                : "text-on-surface-secondary hover:text-on-surface"
            }`}
          >
            {weekParity === "week_b" ? (
              <SlidingPill layoutId="today-seg-1" className="inset-0 -z-10 rounded-sm bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]" />
            ) : null}
            Semana B
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-x-clip px-page-margin pb-[calc(6rem+env(safe-area-inset-bottom,0px))] lg:px-xl lg:pb-xl flex flex-col gap-lg">
        {isDemo ? (
          <DemoModeBanner onStartImport={onStartImport} onCreateSemester={onCreateSemester} />
        ) : null}

        {!isDemo && !user && !syncBannerDismissed ? (
          <section
            aria-label="Aviso de modo local"
            className="bg-primary-container border border-primary/20 rounded-lg px-page-margin py-md flex flex-col sm:flex-row sm:items-center justify-between gap-md"
          >
            <div className="flex items-start sm:items-center gap-md min-w-0">
              <div className="w-8 h-8 rounded-md bg-surface-card border border-primary/20 flex items-center justify-center text-primary shrink-0">
                <Cloud className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-0.5 min-w-0">
                <h2 className="font-title text-title-md text-on-surface">
                  Você está no modo local
                </h2>
                <p className="font-body text-body-md text-on-surface-secondary">
                  Entre ou crie uma conta para sincronizar seus dados entre celular e iPad.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-sm self-end sm:self-center shrink-0">
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-xs px-md py-2 min-h-[40px] rounded-md bg-primary text-on-primary font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 active:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Entrar</span>
              </button>
              <button
                type="button"
                onClick={handleDismissSyncBanner}
                aria-label="Dispensar aviso de modo local"
                className="inline-flex items-center justify-center w-10 h-10 rounded-md text-on-surface-secondary transition-colors duration-120 ease-out hover:bg-surface-card hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </section>
        ) : null}

        {dailyDigest && semester ? (
          <TodayDigestBanner
            digest={dailyDigest}
            subjects={subjects}
            onNavigateToStudies={onNavigateToStudies}
          />
        ) : null}

        {gettingStartedSlot}

        {!semester ? (
          <section
            aria-label="Configuração inicial da grade"
            className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-page-margin lg:p-xl flex flex-col gap-md"
          >
            <div className="flex flex-col gap-xs">
              <h2 className="font-title text-title-md text-on-surface">
                {user
                  ? "Sua conta está pronta — comece montando sua grade"
                  : "Nenhum período cadastrado ainda"}
              </h2>
              <p className="font-body text-body-md text-on-surface-secondary max-w-[560px]">
                Importe sua grade por foto, PDF ou texto com IA, ou cadastre seu primeiro período
                manualmente.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-sm">
              <button
                type="button"
                onClick={onStartImport}
                className="inline-flex items-center gap-xs px-md py-sm bg-primary text-on-primary rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 active:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <ScanLine className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Importar grade com IA</span>
              </button>

              <button
                type="button"
                onClick={onCreateSemester}
                className="inline-flex items-center gap-xs px-md py-sm bg-surface-card text-on-surface border border-outline rounded-md font-label text-body-medium transition-colors duration-120 ease-out hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Plus className="w-4 h-4 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
                <span>Criar período manualmente</span>
              </button>
            </div>

            <div className="pt-sm border-t border-outline flex flex-wrap items-center justify-between gap-sm">
              <button
                type="button"
                onClick={() => void onLoadP6ATemplate().catch((err) => console.error(err))}
                className="inline-flex items-center gap-xs font-label text-label-md text-on-surface-secondary transition-colors duration-120 ease-out hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Carregar modelo de exemplo (P6A)</span>
              </button>

              <button
                type="button"
                onClick={onNavigateToSettings}
                className="font-label text-label-md text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Abrir Ajustes
              </button>
            </div>
          </section>
        ) : (
          <div className="flex flex-col gap-lg lg:grid lg:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)] lg:gap-xl lg:items-start">
            {/* Mobile Hero: Próxima Prática (< lg) */}
            <section aria-labelledby="section-next-practice" className="lg:hidden flex flex-col gap-sm">
              <div className="flex items-center justify-between">
                <h2
                  id="section-next-practice"
                  className="font-label text-label-sm text-on-surface-secondary uppercase tracking-wider"
                >
                  Próxima Prática
                </h2>
                <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                  {semester.code} · {semester.subgroup}
                </span>
              </div>

              {nextPractice ? (
                <article
                  className={`rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex ${getClassCardClasses(
                    {
                      isPractice: true,
                      isFortnightly: isNextPracticeFortnightly,
                      interactive: false,
                    },
                  )}`}
                >
                  {!isNextPracticeFortnightly ? (
                    <div className="w-[3px] shrink-0 bg-practice" aria-hidden="true" />
                  ) : null}
                  <div className="p-page-margin flex-1 min-w-0 flex flex-col gap-md">
                    <div className="flex flex-col gap-sm">
                      <span
                        role="status"
                        className={`self-start inline-flex items-center max-w-full truncate px-sm py-xs rounded-full font-label text-label-sm uppercase tracking-wider ${getClassBadgeClasses(
                          true,
                          isNextPracticeFortnightly,
                        )}`}
                      >
                        {nextPractice.classSession.frequency === "weekly"
                          ? "PRÁTICA SEMANAL"
                          : "PRÁTICA QUINZENAL"}{" "}
                        • {nextPractice.classSession.groupLabel}
                      </span>

                      <h3 className="font-title text-title-md text-on-surface line-clamp-2">
                        {nextPracticeSubject?.name ?? "Prática Clínica"}
                      </h3>

                      <div className="flex items-center gap-xs text-on-surface-secondary min-w-0">
                        <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <p className="font-body text-body-md text-on-surface-secondary tabular-nums truncate">
                          {!nextPractice.isToday
                            ? `${getWeekdayMediumName(nextPractice.dayOfWeek)}, `
                            : ""}
                          {nextPractice.classSession.startTime} – {nextPractice.classSession.endTime} •{" "}
                          {nextPracticeLocation?.name ?? nextPractice.classSession.roomOrObs}
                        </p>
                      </div>
                      {renderAttendanceBadges(
                        nextPractice.classSession,
                        nextPracticeSubject,
                        nextPracticeDateKey,
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-sm pt-xs">
                      {nextPracticeLocation?.mapsUrl ? (
                        <a
                          href={nextPracticeLocation.mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 active:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <Navigation className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span>Abrir no Maps</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenClassDetail(nextPractice.classSession, nextPracticeDateKey)
                          }
                          className="inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium"
                        >
                          <span>Ver detalhes</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          onOpenClassDetail(nextPractice.classSession, nextPracticeDateKey)
                        }
                        className="inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-surface-card text-on-surface border border-outline rounded-md font-label text-body-medium tabular-nums transition-colors duration-120 ease-out hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <ListChecks
                          className="w-3.5 h-3.5 text-primary shrink-0"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>
                          Checklist ({nextChecklistChecked}/{nextChecklistTotal})
                        </span>
                      </button>
                    </div>
                  </div>
                </article>
              ) : (
                <article className="bg-surface-card border border-outline rounded-lg p-page-margin">
                  <p className="font-body text-body-md text-on-surface-secondary">
                    Nenhuma prática cadastrada para este período.
                  </p>
                </article>
              )}
            </section>

            {/* Coluna Esquerda (65% no lg:): Linha do Tempo do Dia */}
            <section aria-labelledby="section-timeline" className="min-w-0 flex flex-col gap-md">
              <div className="flex items-center justify-between">
                <h2 id="section-timeline" className="font-title text-title-md text-on-surface">
                  {isWeekend && previewMondayOnWeekend
                    ? "Prévia de Segunda-feira"
                    : "Linha do Tempo do Dia"}
                </h2>
                <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                  <span className="lg:hidden">
                    {mobileTimeline.length} {mobileTimeline.length === 1 ? "bloco" : "blocos"}
                  </span>
                  <span className="hidden lg:inline">
                    {fullTimeline.length} {fullTimeline.length === 1 ? "bloco" : "blocos"}
                  </span>
                </span>
              </div>

              {isWeekend && !previewMondayOnWeekend ? (
                <article className="bg-surface-card border border-outline rounded-lg p-page-margin flex flex-col gap-sm">
                  <div className="flex items-center gap-sm text-on-surface">
                    <Calendar className="w-4 h-4 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <h3 className="font-title text-title-md text-on-surface">
                      Fim de semana sem aulas regulares
                    </h3>
                  </div>
                  <p className="font-body text-body-md text-on-surface-secondary">
                    Aproveite para colocar as revisões espaçadas em dia ou visualizar a linha do
                    tempo da próxima segunda-feira.
                  </p>
                  <div className="flex flex-wrap items-center gap-sm pt-xs">
                    <button
                      type="button"
                      onClick={onTogglePreviewMonday}
                      className="px-md py-sm min-h-[40px] bg-surface-subtle text-on-surface border border-outline rounded-md font-label text-body-medium hover:bg-outline/40"
                    >
                      Ver prévia de Segunda
                    </button>
                    {!isReadOnly ? (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenWindowPlanner({
                            dayOfWeek: 1,
                            dateKey: todayKey,
                            weekParity,
                            startTime: "08:00",
                            endTime: "12:00",
                            shiftLabel: "FIM DE SEMANA",
                            initialMode: "focus",
                          })
                        }
                        className="px-md py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90"
                      >
                        Iniciar foco
                      </button>
                    ) : null}
                  </div>
                </article>
              ) : (
                <>
                  {isWeekend && previewMondayOnWeekend ? (
                    <button
                      type="button"
                      onClick={onTogglePreviewMonday}
                      className="self-start font-label text-label-sm text-primary hover:underline"
                    >
                      Voltar para visão de fim de semana
                    </button>
                  ) : null}

                  {/* Timeline Mobile (< lg) */}
                  <div className="lg:hidden min-w-0 flex flex-col gap-md">
                    {mobileTimeline.length === 0 ? (
                      <article className="bg-study-window-container border border-dashed border-outline-dashed rounded-lg p-page-margin flex flex-col gap-sm">
                        <p className="font-body text-body-md text-on-surface-secondary">
                          Nenhuma atividade restante agendada para hoje.
                        </p>
                        {!isReadOnly ? (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenWindowPlanner({
                                dayOfWeek: effectiveDay ?? 1,
                                dateKey: timelineDateKey,
                                weekParity: effectiveParity,
                                startTime: "08:00",
                                endTime: "12:00",
                                shiftLabel: "MANHÃ",
                                initialMode: "focus",
                              })
                            }
                            className="self-start inline-flex items-center gap-xs px-md py-2 min-h-[40px] bg-surface-card border border-outline rounded-md font-label text-label-md text-primary hover:bg-surface-subtle"
                          >
                            <Play className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                            <span>Iniciar bloco de foco</span>
                          </button>
                        ) : null}
                      </article>
                    ) : (
                      mobileTimeline.map((block) => {
                        if (block.kind === "free") {
                          const plannedBlocks = getBlocksForWindow(freeWindowBlocks, {
                            semesterId: semester.id,
                            dayOfWeek: effectiveDay ?? 1,
                            weekParity: effectiveParity,
                            dateKey: timelineDateKey,
                            windowStart: block.startTime,
                            windowEnd: block.endTime,
                          });
                          const occupancy = computeWindowOccupancy(
                            block.startTime,
                            block.endTime,
                            plannedBlocks,
                          );

                          return (
                            <div key={block.id} className="grid grid-cols-[48px_minmax(0,1fr)] gap-md items-start">
                              <div className="pt-xs flex flex-col items-end tabular-nums">
                                <span className="font-label text-label-md text-on-surface">
                                  {block.startTime}
                                </span>
                                <span className="font-label text-label-sm text-on-surface-secondary">
                                  {block.endTime}
                                </span>
                              </div>

                              <article className="min-w-0 overflow-hidden bg-study-window-container border border-dashed border-outline-dashed rounded-lg p-md flex flex-col gap-sm">
                                <div className="flex items-start justify-between gap-sm">
                                  <div className="min-w-0 flex flex-wrap items-center gap-xs">
                                    <span
                                      role="status"
                                      className="inline-flex items-center px-sm py-xs rounded-full bg-surface-card border border-outline text-on-surface-secondary font-label text-label-sm uppercase tracking-wider"
                                    >
                                      Janela Livre
                                    </span>
                                    {plannedBlocks.length > 0 && occupancy.freeMinutes > 0 ? (
                                      <span className="font-label text-label-sm text-primary tabular-nums">
                                        {formatMinutesBrief(occupancy.freeMinutes)} livres
                                      </span>
                                    ) : null}
                                  </div>
                                  {!isReadOnly || plannedBlocks.length > 0 ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenWindowPlanner({
                                          dayOfWeek: effectiveDay ?? 1,
                                          dateKey: timelineDateKey,
                                          weekParity: effectiveParity,
                                          startTime: block.startTime,
                                          endTime: block.endTime,
                                          shiftLabel: inferShiftLabel(block.startTime),
                                        })
                                      }
                                      className="shrink-0 inline-flex items-center gap-xs px-sm py-2 min-h-[40px] rounded-md bg-surface-card border border-outline font-label text-label-md text-primary transition-colors duration-120 ease-out hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                                    >
                                      <Play className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                                      <span>{plannedBlocks.length > 0 ? "Gerenciar" : "Planejar"}</span>
                                    </button>
                                  ) : null}
                                </div>

                                {plannedBlocks.length > 0 ? (
                                  <ul className="min-w-0 flex flex-col gap-xs">
                                    {plannedBlocks.map((b) => {
                                      const isDone = isBlockCompletedOnDate(b, timelineDateKey);
                                      return (
                                        <li key={b.id} className="min-w-0">
                                          <button
                                            type="button"
                                            role="checkbox"
                                            aria-checked={isDone}
                                            disabled={isReadOnly}
                                            onClick={() => {
                                              if (!isReadOnly) {
                                                onToggleFreeBlockCompleted(b.id, timelineDateKey);
                                              }
                                            }}
                                            className="w-full min-w-0 overflow-hidden bg-surface-card border border-outline rounded-md px-sm py-xs min-h-[40px] flex items-center gap-xs text-left hover:bg-surface-subtle"
                                          >
                                            <span
                                              className={`w-4 h-4 rounded-sm flex items-center justify-center shrink-0 ${
                                                isDone
                                                  ? "bg-primary border border-primary"
                                                  : "bg-surface border border-outline-dashed"
                                              }`}
                                            >
                                              <AnimatedCheck checked={isDone} className="w-3 h-3 text-on-primary" strokeWidth={1.75} />
                                            </span>
                                            <FreeBlockCategoryIcon
                                              category={b.category}
                                              className="w-3.5 h-3.5 text-primary shrink-0"
                                            />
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
                                          </button>
                                        </li>
                                      );
                                    })}
                                  </ul>
                                ) : (
                                  <p className="font-body text-body-md text-on-surface text-pretty tabular-nums">
                                    {block.label}
                                  </p>
                                )}
                              </article>
                            </div>
                          );
                        }

                        const cls = block.classSession!;
                        const subject = subjectMap.get(cls.subjectId);
                        const location = cls.locationId ? locationMap.get(cls.locationId) : undefined;
                        const isPractice = cls.classType === "practice";
                        const isFortnightly = isFortnightlyClass(cls.frequency);
                        const prof = cls.professorOverride || subject?.professor || "A definir";

                        return (
                          <div key={block.id} className="grid grid-cols-[48px_minmax(0,1fr)] gap-md items-start">
                            <div className="pt-xs flex flex-col items-end tabular-nums">
                              <span className="font-label text-label-md text-on-surface">
                                {cls.startTime}
                              </span>
                              <span className="font-label text-label-sm text-on-surface-secondary">
                                {cls.endTime}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => onOpenClassDetail(cls, timelineDateKey)}
                              className={`w-full min-w-0 text-left rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${getClassCardClasses(
                                { isPractice, isFortnightly },
                              )}`}
                            >
                              {!isFortnightly ? (
                                <div
                                  className={`w-[3px] shrink-0 ${isPractice ? "bg-practice" : "bg-theory"}`}
                                  aria-hidden="true"
                                />
                              ) : null}
                              <div className="p-md flex-1 flex flex-col gap-xs min-w-0">
                                <div className="flex items-start justify-between gap-sm">
                                  <h3 className="font-title text-title-md text-on-surface truncate">
                                    {subject?.name ?? "Disciplina"}
                                  </h3>
                                  <span
                                    className={`shrink-0 inline-flex items-center px-sm py-xs rounded-full font-label text-label-sm ${getClassBadgeClasses(
                                      isPractice,
                                      isFortnightly,
                                    )}`}
                                  >
                                    {isFortnightly
                                      ? isPractice
                                        ? "Prática Quinzenal"
                                        : "Teórica Quinzenal"
                                      : isPractice
                                        ? "Prática"
                                        : "Teórica"}
                                  </span>
                                </div>
                                <p className="font-body text-body-md text-on-surface-secondary truncate">
                                  {location?.name ?? cls.roomOrObs} • {cls.groupLabel}
                                </p>
                                <div className="flex items-center gap-xs pt-xs text-on-surface-secondary">
                                  <User className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                                  <span className="font-label text-label-md text-on-surface-secondary truncate">
                                    Prof. {prof}
                                  </span>
                                </div>
                                {renderAttendanceBadges(cls, subject, timelineDateKey)}
                              </div>
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Timeline Completa iPad / Desktop (lg:) */}
                  <div className="hidden lg:flex flex-col gap-md">
                    {fullTimeline.length === 0 ? (
                      <article className="bg-study-window-container border border-dashed border-outline-dashed rounded-lg p-page-margin flex items-center justify-between gap-md">
                        <p className="font-body text-body-md text-on-surface-secondary">
                          Nenhuma aula agendada para este dia na semana selecionada.
                        </p>
                        {!isReadOnly ? (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenWindowPlanner({
                                dayOfWeek: effectiveDay ?? 1,
                                dateKey: timelineDateKey,
                                weekParity: effectiveParity,
                                startTime: "08:00",
                                endTime: "12:00",
                                shiftLabel: "MANHÃ",
                              })
                            }
                            className="shrink-0 inline-flex items-center gap-xs px-md py-sm bg-surface-card text-primary border border-outline rounded-md font-label text-body-medium hover:bg-surface-subtle"
                          >
                            <Play className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                            <span>Planejar janela</span>
                          </button>
                        ) : null}
                      </article>
                    ) : (
                      fullTimeline.map((block) => {
                        if (block.kind === "free") {
                          const plannedBlocks = getBlocksForWindow(freeWindowBlocks, {
                            semesterId: semester.id,
                            dayOfWeek: effectiveDay ?? 1,
                            weekParity: effectiveParity,
                            dateKey: timelineDateKey,
                            windowStart: block.startTime,
                            windowEnd: block.endTime,
                          });
                          const occupancy = computeWindowOccupancy(
                            block.startTime,
                            block.endTime,
                            plannedBlocks,
                          );

                          return (
                            <div key={block.id} className="grid grid-cols-[96px_minmax(0,1fr)] gap-md items-start">
                              <div className="pt-md flex flex-col items-end tabular-nums">
                                <span className="font-label text-label-md text-on-surface">
                                  {block.startTime} – {block.endTime}
                                </span>
                                <span className="font-label text-label-sm text-on-surface-secondary">
                                  {formatCompactDuration(block.durationMinutes)}
                                </span>
                              </div>

                              <article className="min-w-0 overflow-hidden bg-study-window-container border border-dashed border-outline-dashed rounded-lg p-page-margin flex flex-col gap-sm">
                                <div className="flex items-center justify-between gap-md">
                                  <div className="min-w-0 flex flex-wrap items-center gap-xs">
                                    <span
                                      role="status"
                                      className="inline-flex items-center px-sm py-xs rounded-full bg-surface-card border border-outline text-on-surface-secondary font-label text-label-sm uppercase tracking-wider"
                                    >
                                      Janela Livre
                                    </span>
                                    {plannedBlocks.length > 0 && occupancy.freeMinutes > 0 ? (
                                      <span className="font-label text-label-sm text-primary tabular-nums">
                                        {formatMinutesBrief(occupancy.freeMinutes)} livres restantes
                                      </span>
                                    ) : null}
                                  </div>

                                  {!isReadOnly || plannedBlocks.length > 0 ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenWindowPlanner({
                                          dayOfWeek: effectiveDay ?? 1,
                                          dateKey: timelineDateKey,
                                          weekParity: effectiveParity,
                                          startTime: block.startTime,
                                          endTime: block.endTime,
                                          shiftLabel: inferShiftLabel(block.startTime),
                                        })
                                      }
                                      className="shrink-0 inline-flex items-center gap-xs px-md py-sm bg-surface-card text-primary border border-outline rounded-md font-label text-body-medium transition-colors duration-120 ease-out hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                                    >
                                      <Play className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                                      <span>{plannedBlocks.length > 0 ? "Gerenciar" : "Planejar"}</span>
                                    </button>
                                  ) : null}
                                </div>

                                {plannedBlocks.length > 0 ? (
                                  <ul className="min-w-0 flex flex-col gap-xs">
                                    {plannedBlocks.map((b) => {
                                      const isDone = isBlockCompletedOnDate(b, timelineDateKey);
                                      return (
                                        <li key={b.id} className="min-w-0">
                                          <button
                                            type="button"
                                            role="checkbox"
                                            aria-checked={isDone}
                                            disabled={isReadOnly}
                                            onClick={() => {
                                              if (!isReadOnly) {
                                                onToggleFreeBlockCompleted(b.id, timelineDateKey);
                                              }
                                            }}
                                            className="w-full min-w-0 bg-surface-card border border-outline rounded-md px-sm py-xs min-h-[40px] flex items-center gap-sm text-left hover:bg-surface-subtle"
                                          >
                                            <span
                                              className={`w-4 h-4 rounded-sm flex items-center justify-center shrink-0 ${
                                                isDone
                                                  ? "bg-primary border border-primary"
                                                  : "bg-surface border border-outline-dashed"
                                              }`}
                                            >
                                              <AnimatedCheck checked={isDone} className="w-3 h-3 text-on-primary" strokeWidth={1.75} />
                                            </span>
                                            <FreeBlockCategoryIcon
                                              category={b.category}
                                              className="w-3.5 h-3.5 text-primary shrink-0"
                                            />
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
                                          </button>
                                        </li>
                                      );
                                    })}
                                  </ul>
                                ) : (
                                  <p className="font-body text-body-md text-on-surface tabular-nums">
                                    {block.label}
                                  </p>
                                )}
                              </article>
                            </div>
                          );
                        }

                        const cls = block.classSession!;
                        const subject = subjectMap.get(cls.subjectId);
                        const location = cls.locationId ? locationMap.get(cls.locationId) : undefined;
                        const isPractice = cls.classType === "practice";
                        const isFortnightly = isFortnightlyClass(cls.frequency);
                        const prof = cls.professorOverride || subject?.professor || "A definir";
                        const isSelected = selectedClassId === cls.id;
                        const freqBadge = isPractice
                          ? isFortnightly
                            ? "Prática Quinzenal"
                            : "Prática Semanal"
                          : isFortnightly
                            ? "Teórica Quinzenal"
                            : "Teórica";

                        return (
                          <div key={block.id} className="grid grid-cols-[96px_minmax(0,1fr)] gap-md items-start">
                            <div className="pt-md flex flex-col items-end tabular-nums">
                              <span className="font-label text-label-md text-on-surface">
                                {cls.startTime} – {cls.endTime}
                              </span>
                              <span className="font-label text-label-sm text-on-surface-secondary">
                                {formatCompactDuration(block.durationMinutes)}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => onOpenClassDetail(cls, timelineDateKey)}
                              className={`w-full min-w-0 text-left rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${getClassCardClasses(
                                { isPractice, isFortnightly, isSelected },
                              )}`}
                            >
                              {!isFortnightly ? (
                                <div
                                  className={`w-[3px] shrink-0 ${isPractice ? "bg-practice" : "bg-theory"}`}
                                  aria-hidden="true"
                                />
                              ) : null}
                              <div className="p-page-margin flex-1 flex flex-col gap-xs min-w-0">
                                <div className="flex items-center justify-between gap-sm">
                                  <h3 className="font-title text-title-md text-on-surface truncate">
                                    {subject?.name ?? "Disciplina"}
                                  </h3>
                                  <span
                                    className={`shrink-0 inline-flex items-center px-sm py-xs rounded-full font-label text-label-sm ${getClassBadgeClasses(
                                      isPractice,
                                      isFortnightly,
                                    )}`}
                                  >
                                    {freqBadge}
                                  </span>
                                </div>
                                <p className="font-body text-body-md text-on-surface-secondary truncate">
                                  {location?.name ?? cls.roomOrObs} • {cls.groupLabel}
                                </p>
                                <div className="flex items-center gap-xs pt-xs text-on-surface-secondary">
                                  <User className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                                  <span className="font-label text-label-md text-on-surface-secondary truncate">
                                    Prof. {prof}
                                  </span>
                                </div>
                                {renderAttendanceBadges(cls, subject, timelineDateKey)}
                              </div>
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              )}
            </section>

            {/* Mobile Footer Card: Revisões de Hoje (< lg) */}
            <section aria-labelledby="section-reviews" className="lg:hidden">
              <h2 id="section-reviews" className="sr-only">
                Revisões de Hoje
              </h2>
              <button
                type="button"
                onClick={onNavigateToStudies}
                className="w-full text-left bg-warning-container border border-outline rounded-lg px-page-margin py-md flex items-center justify-between gap-md transition-opacity duration-120 ease-out hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <div className="flex items-center gap-md">
                  <div className="w-8 h-8 rounded-md bg-surface-card border border-outline flex items-center justify-center text-warning shrink-0">
                    <BellRing className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-label text-label-sm text-warning uppercase tracking-wider">
                      Revisões de Hoje
                    </span>
                    <span className="font-body text-body-medium text-on-surface tabular-nums">
                      {pendingReviewsCount === 0
                        ? "Nenhuma revisão espaçada pendente"
                        : pendingReviewsCount === 1
                          ? "1 revisão espaçada pendente"
                          : `${pendingReviewsCount} revisões espaçadas pendentes`}
                    </span>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-warning shrink-0" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </section>

            {/* Coluna Direita (35% no lg:): Painel Lateral Fixo de Ação */}
            <aside
              aria-label="Ações e revisões do dia"
              className="hidden lg:flex flex-col gap-md min-w-0 sticky top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto"
            >
              {/* Card 1: Próxima Prática & Checklist Expandido */}
              <article
                className={`rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col shrink-0 ${getClassCardClasses(
                  {
                    isPractice: true,
                    isFortnightly: isNextPracticeFortnightly,
                    interactive: false,
                    accentSide: "top",
                  },
                )}`}
              >
                {!isNextPracticeFortnightly ? (
                  <div className="w-full h-[3px] bg-practice" aria-hidden="true" />
                ) : null}
                {nextPractice ? (
                  <div className="p-page-margin flex flex-col gap-md">
                    <div className="flex flex-col gap-xs">
                      <div className="flex items-center justify-between gap-xs">
                        <span className="font-label text-label-sm text-on-practice-container uppercase tracking-wider">
                          Próxima Prática & Checklist
                        </span>
                        {isNextPracticeFortnightly ? (
                          <span
                            className={`shrink-0 inline-flex items-center px-1.5 py-[1px] rounded-sm font-label text-label-sm ${getClassBadgeClasses(
                              true,
                              true,
                            )}`}
                          >
                            Quinzenal
                          </span>
                        ) : null}
                      </div>
                      <h2 className="font-title text-title-md text-on-surface line-clamp-2">
                        {nextPracticeSubject?.name ?? "Prática Clínica"} •{" "}
                        {nextPracticeLocation?.name ?? nextPractice.classSession.roomOrObs}
                      </h2>
                      <p className="font-label text-label-md text-on-surface-secondary tabular-nums">
                        {!nextPractice.isToday
                          ? `${getWeekdayMediumName(nextPractice.dayOfWeek)}, `
                          : "Hoje, "}
                        {nextPractice.classSession.startTime} – {nextPractice.classSession.endTime}
                      </p>
                      {renderAttendanceBadges(
                        nextPractice.classSession,
                        nextPracticeSubject,
                        nextPracticeDateKey,
                      )}
                    </div>

                    {nextPracticeLocation?.mapsUrl ? (
                      <a
                        href={nextPracticeLocation.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full inline-flex items-center justify-center gap-xs px-page-margin py-sm bg-primary text-on-primary rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <Navigation className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span>Abrir no Maps</span>
                      </a>
                    ) : null}

                    {nextChecklistItems.length > 0 ? (
                      <div className="pt-sm border-t border-outline flex flex-col gap-sm">
                        <div className="flex items-center justify-between">
                          <span className="font-label text-label-sm text-on-surface-secondary uppercase tracking-wider">
                            Checklist
                          </span>
                          <span className="font-label text-label-sm text-primary tabular-nums">
                            {nextChecklistChecked}/{nextChecklistTotal}
                          </span>
                        </div>

                        <ul className="flex flex-col gap-xs">
                          {nextChecklistItems.map((item) => {
                            const checked = nextCheckedSet.has(item);
                            return (
                              <li key={item}>
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={checked}
                                  disabled={isReadOnly}
                                  onClick={() => {
                                    if (!isReadOnly) {
                                      onToggleChecklistItem(
                                        nextPractice.classSession.id,
                                        nextPracticeDateKey,
                                        item,
                                      );
                                    }
                                  }}
                                  className={`w-full flex items-center gap-sm py-sm min-h-[40px] text-left rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                                    isReadOnly ? "opacity-75 cursor-not-allowed" : ""
                                  }`}
                                >
                                  <span
                                    className={`w-4 h-4 rounded-sm flex items-center justify-center shrink-0 transition-colors duration-120 ease-out ${
                                      checked
                                        ? "bg-primary border border-primary"
                                        : "bg-surface-card border border-outline-dashed"
                                    }`}
                                  >
                                    <AnimatedCheck checked={checked} className="w-3 h-3 text-on-primary" strokeWidth={1.75} />
                                  </span>
                                  <span
                                    className={`font-body text-body-md ${
                                      checked
                                        ? "text-on-surface-secondary line-through"
                                        : "text-on-surface"
                                    }`}
                                  >
                                    {item}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="p-page-margin">
                    <p className="font-body text-body-md text-on-surface-secondary">
                      Nenhuma prática cadastrada para este período.
                    </p>
                  </div>
                )}
              </article>

              {/* Card 2: Revisões de Hoje Acionáveis */}
              <article className="bg-warning-container border border-outline rounded-lg p-page-margin flex flex-col gap-sm">
                <div className="flex items-center justify-between gap-sm">
                  <div className="flex items-center gap-xs">
                    <BellRing className="w-4 h-4 text-warning shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <h2 className="font-title text-title-md text-on-surface">Revisões de Hoje</h2>
                  </div>
                  <span className="font-label text-label-sm text-warning tabular-nums">
                    {pendingReviewsCount}{" "}
                    {pendingReviewsCount === 1 ? "pendente" : "pendentes"}
                  </span>
                </div>

                {dueReviews.length === 0 ? (
                  <div className="flex items-center justify-between gap-sm pt-xs">
                    <p className="font-body text-body-md text-on-surface-secondary">
                      Nenhuma revisão pendente para hoje.
                    </p>
                    <button
                      type="button"
                      onClick={onNavigateToStudies}
                      className="font-label text-label-sm text-primary hover:underline shrink-0"
                    >
                      Ver estudos
                    </button>
                  </div>
                ) : (
                  <ul className="flex flex-col gap-xs">
                    {dueReviews.map((review) => {
                      const topic = topicMap.get(review.topicId);
                      const subject = topic ? subjectMap.get(topic.subjectId) : undefined;
                      const isDone = review.completedAt !== null;
                      const scheduledBlock = freeWindowBlocks.find((b) => b.reviewId === review.id);

                      return (
                        <li
                          key={review.id}
                          className="bg-surface-card border border-outline rounded-md overflow-hidden flex flex-col"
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
                            className={`w-full p-sm min-h-[44px] flex items-center gap-sm text-left transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                              isReadOnly
                                ? "opacity-75 cursor-not-allowed"
                                : "hover:bg-surface-subtle"
                            }`}
                          >
                            <span
                              className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors duration-120 ease-out ${
                                isDone
                                  ? "bg-primary border-primary"
                                  : "border-outline-dashed bg-surface-card"
                              }`}
                            >
                              <AnimatedCheck checked={isDone} className="w-2.5 h-2.5 text-on-primary" strokeWidth={1.75} />
                            </span>
                            <div className="flex-1 min-w-0">
                              <p
                                className={`font-body text-body-medium truncate ${
                                  isDone
                                    ? "line-through text-on-surface-secondary"
                                    : "text-on-surface"
                                }`}
                              >
                                {topic?.title ?? "Tema de estudo"}
                              </p>
                              <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                                {subject?.name ?? "Disciplina"} • {review.intervalDays}d
                              </span>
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
                            <div className="px-sm py-xs bg-surface-subtle/60 border-t border-outline/60 flex items-center justify-between gap-xs flex-wrap">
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
                                    className="min-h-[40px] lg:min-h-[28px] min-w-[40px] lg:min-w-0 px-xs py-xxs rounded-sm bg-surface-card border border-outline font-label text-label-sm text-on-surface-secondary hover:text-on-surface disabled:opacity-45"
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
                                    className="min-h-[40px] lg:min-h-[28px] min-w-[40px] lg:min-w-0 px-xs py-xxs rounded-sm bg-surface-card border border-outline font-label text-label-sm text-on-surface-secondary hover:text-on-surface disabled:opacity-45"
                                  >
                                    +3d
                                  </button>
                                </div>
                              ) : <span />}

                              {scheduledBlock ? (
                                <span className="px-xs py-xxs rounded-full bg-primary-container text-primary font-label text-[11px] tabular-nums">
                                  Na Grade · {scheduledBlock.startTime}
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
                                  className="inline-flex items-center gap-xxs min-h-[40px] lg:min-h-[28px] px-xs py-xxs rounded-sm bg-primary-container text-primary font-label text-label-sm hover:opacity-85 disabled:opacity-45"
                                >
                                  <CalendarPlus className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                                  <span>Encaixar</span>
                                </button>
                              ) : null}
                            </div>
                            </m.div>
                          ) : null}
                          </AnimatePresence>
                          <ReviewRatingPrompt
                            compact
                            open={isDone && !isReadOnly && Boolean(onRateReview && ratingPromptReviewIds?.has(review.id))}
                            topicTitle={topic?.title ?? "tema"}
                            onRate={(rating) => onRateReview?.(review.id, rating)}
                          />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </article>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
