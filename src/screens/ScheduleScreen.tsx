import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { m } from "motion/react";
import {
  CalendarClock,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FoldVertical,
  Layers,
  ListTodo,
  Lock,
  MapPin,
  Plus,
  ScanLine,
  Share2,
  User,
} from "lucide-react";
import { FreeBlockCategoryIcon } from "../components/FreeWindowPlannerSheet";
import { useDismissable } from "../hooks/useDismissable";
import { useIsDesktop } from "../hooks/useMediaQuery";
import { useNow } from "../hooks/useNow";
import { useHorizontalSwipe } from "../hooks/useHorizontalSwipe";
import {
  getClassBadgeClasses,
  getClassCardClasses,
  isFortnightlyClass,
} from "../lib/classCardStyles";
import {
  formatShortPtDate,
  getIsoWeekday,
  getWeekdayName,
  getWeekdayShortLabel,
  timeToMinutes,
  toDateKey,
} from "../lib/dateUtils";
import {
  computeNowLineOffset,
  computeWeekOffsetForDate,
  formatWeekRangeLabel,
  getDayOfMonth,
  groupExamsByDateKey,
  isSessionPast,
  resolveViewedWeek,
} from "../lib/weekGridEngine";
import { useAnyPanelOpen } from "../lib/openPanels";
import {
  buildMobileShiftTimeline,
  computeDesktopTimeGrid,
  computeWindowOccupancy,
  formatMinutesBrief,
  getBlocksForWindow,
  isBlockCompletedOnDate,
} from "../lib/freeWindowEngine";
import { computeWeeklySummary } from "../lib/scheduleEngine";
import type {
  AttendanceStatus,
  ClassAttendance,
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
import { MonthlyScheduleView } from "../components/MonthlyScheduleView";
import { SegmentedControl } from "../components/SegmentedControl";
import { buildTimeAxis, computeWeekLoad } from "../lib/timeAxisEngine";
import { GradePendingsPanel, REVIEW_DRAG_TYPE } from "../components/GradePendingsPanel";
import { computeGradePendings } from "../lib/gradePendingsEngine";
import {
  getLocationMapsLink,
  resolveClassCardAction,
  summarizeWindowOccupancy,
} from "../lib/classCardEngine";
import {
  computeSubjectAttendanceStats,
  describeAbsenceAllowance,
  getAttendanceForOccurrence,
} from "../lib/attendanceEngine";
import {
  AttendanceMark,
  ClassCardActionBar,
  OccupancyBar,
  useClassHoverPreview,
} from "../components/ClassCardParts";

import { SlidingPill } from "../components/MotionPrimitives";
import { EASE_CLINICAL } from "../lib/motion";
interface ScheduleScreenProps {
  semesters: Semester[];
  selectedSemester: Semester | undefined;
  onSelectSemester: (semesterId: string) => void;
  weekParity: WeekParity;
  onSelectWeekParity?: (parity: WeekParity) => void;
  selectedDay: DayOfWeek;
  onSelectDay: (day: DayOfWeek) => void;
  selectedClassId: string | null;
  classes: ClassSession[];
  subjects: Subject[];
  locations: PracticeLocation[];
  exams?: Exam[];
  freeWindowBlocks: FreeWindowBlock[];
  reviews?: SpacedReview[];
  topics?: StudyTopic[];
  onToggleReview?: (reviewId: string) => void;
  onScheduleReviewInWindow?: (review: SpacedReview) => Promise<void>;
  onScheduleReviewAtWindow?: (review: SpacedReview, window: FreeWindowContext) => Promise<void>;
  classAttendance?: ClassAttendance[];
  onSetAttendance?: (cls: ClassSession, dateKey: string, status: AttendanceStatus) => void;
  onCreateFieldNote?: (cls: ClassSession) => void;
  onOpenAddClass: () => void;
  onOpenClassDetail: (cls: ClassSession, dateKey: string) => void;
  onOpenWindowPlanner: (context: FreeWindowContext) => void;
  onOpenExamModal?: (exam: Exam) => void;
  onPlanExamPrep?: (exam: Exam) => void;
  onCreateSemester?: () => void;
  onStartImport?: () => void;
  onShareSchedule?: () => Promise<void>;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

interface WeekNavigatorProps {
  rangeLabel: string;
  parityLabel: string;
  isAnchorWeek: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
  layout: "toolbar" | "bar";
}

/** "Hoje ‹ ›" week navigation; `bar` is the full-width mobile variant with the range label. */
function WeekNavigator({
  rangeLabel,
  parityLabel,
  isAnchorWeek,
  onPrevious,
  onNext,
  onToday,
  layout,
}: WeekNavigatorProps) {
  const iconButton =
    "inline-flex items-center justify-center w-10 h-10 lg:w-9 lg:h-9 shrink-0 bg-surface-card text-on-surface-secondary border border-outline rounded-md transition-colors duration-120 ease-out hover:bg-surface-subtle hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
  const todayButton = (
    <button
      type="button"
      onClick={onToday}
      disabled={isAnchorWeek}
      aria-label="Hoje: voltar para a semana atual"
      aria-keyshortcuts="T"
      title="Ir para a semana atual (T)"
      className="inline-flex items-center px-md min-h-[40px] lg:min-h-[36px] shrink-0 bg-surface-card text-on-surface border border-outline rounded-md font-label text-body-medium transition-colors duration-120 ease-out hover:bg-surface-subtle disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-surface-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      Hoje
    </button>
  );
  const previous = (
    <button
      type="button"
      onClick={onPrevious}
      aria-label="Semana anterior"
      aria-keyshortcuts="ArrowLeft"
      title="Semana anterior (←)"
      className={iconButton}
    >
      <ChevronLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
  const next = (
    <button
      type="button"
      onClick={onNext}
      aria-label="Próxima semana"
      aria-keyshortcuts="ArrowRight"
      title="Próxima semana (→)"
      className={iconButton}
    >
      <ChevronRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
    </button>
  );

  if (layout === "toolbar") {
    return (
      <nav aria-label="Navegação semanal" className="flex items-center gap-xs">
        {todayButton}
        {previous}
        {next}
      </nav>
    );
  }

  return (
    <nav aria-label="Navegação semanal" className="flex items-center gap-sm">
      {previous}
      <div className="flex-1 min-w-0 flex flex-col items-center" aria-live="polite">
        <span className="font-title text-title-md text-on-surface tabular-nums truncate">
          {rangeLabel}
        </span>
        <span className="font-label text-label-sm text-on-surface-secondary">{parityLabel}</span>
      </div>
      {next}
      {todayButton}
    </nav>
  );
}

interface ExamChipProps {
  exam: Exam;
  subjectName: string | undefined;
  readOnly: boolean;
  onOpen: (exam: Exam) => void;
  size: "compact" | "comfortable";
}

/** Exam entry for the "Dia todo" row (desktop) and the selected day (mobile). */
function ExamChip({ exam, subjectName, readOnly, onOpen, size }: ExamChipProps) {
  const label = `${subjectName ?? "Disciplina"} — ${exam.title}`;
  const meta = [exam.examTime, exam.room].filter(Boolean).join(" · ");
  const compact = size === "compact";
  const content = (
    <>
      <CalendarClock
        className={`${compact ? "w-3 h-3" : "w-4 h-4"} shrink-0 text-warning`}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 flex flex-col">
        <span
          className={`truncate text-on-surface ${
            compact ? "font-label text-[11px] leading-[14px]" : "font-body text-body-medium"
          }`}
        >
          {label}
        </span>
        {meta ? (
          <span
            className={`truncate text-warning tabular-nums ${
              compact ? "font-label text-[10px] leading-[13px]" : "font-label text-label-sm"
            }`}
          >
            {meta}
          </span>
        ) : null}
      </span>
    </>
  );
  const base = `w-full min-w-0 flex items-center text-left bg-warning-container border border-warning/30 ${
    compact ? "gap-1 rounded-sm px-1.5 py-1" : "gap-sm rounded-md px-md py-sm min-h-[44px]"
  }`;

  if (readOnly) {
    return (
      <div className={base} title={label}>
        {content}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onOpen(exam)}
      title={label}
      aria-label={`Prova: ${label}${meta ? `, ${meta}` : ""}`}
      className={`${base} transition-[opacity,transform] duration-120 ease-out hover:opacity-85 active:scale-[0.99] motion-reduce:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary`}
    >
      {content}
    </button>
  );
}

const DAYS: DayOfWeek[] = [1, 2, 3, 4, 5];

const DESKTOP_VIEW_TABS = [
  { id: "week", label: "Semana" },
  { id: "month", label: "Mês" },
] as const;

const MOBILE_VIEW_TABS = [
  { id: "week", label: "Semana" },
  { id: "month", label: "Mês" },
  { id: "pending", label: "Pendências" },
] as const;

const PANEL_STORAGE_KEY = "medflow_grade_pending_panel_v1";

function readPanelPreference(): boolean {
  try {
    return window.localStorage.getItem(PANEL_STORAGE_KEY) !== "hidden";
  } catch {
    return true;
  }
}
const DESKTOP_PIXELS_PER_HOUR = 68;
const COLLAPSED_HOUR_PX = 18;
const COMPACT_STORAGE_KEY = "medflow_grade_compact_hours_v1";

function readCompactPreference(): boolean {
  try {
    return window.localStorage.getItem(COMPACT_STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function ScheduleScreen({
  semesters,
  selectedSemester,
  onSelectSemester,
  weekParity,
  selectedDay,
  onSelectDay,
  selectedClassId,
  classes,
  subjects,
  locations,
  exams = [],
  freeWindowBlocks,
  reviews = [],
  topics = [],
  onToggleReview,
  onScheduleReviewInWindow,
  onScheduleReviewAtWindow,
  classAttendance = [],
  onSetAttendance,
  onCreateFieldNote,
  onOpenAddClass,
  onOpenClassDetail,
  onOpenWindowPlanner,
  onOpenExamModal,
  onPlanExamPrep,
  onCreateSemester,
  onStartImport,
  onShareSchedule,
}: ScheduleScreenProps) {
  const [semesterMenuOpen, setSemesterMenuOpen] = useState(false);
  const [selectedViewMode, setViewMode] = useState<"week" | "month" | "pending">("week");
  const [panelOpen, setPanelOpen] = useState(readPanelPreference);
  const [compactHours, setCompactHours] = useState(readCompactPreference);
  const [draggingReviewId, setDraggingReviewId] = useState<string | null>(null);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);
  // Weeks away from the anchor week (current week, or next one on weekends).
  const [weekOffset, setWeekOffset] = useState(0);
  // Direction of the last day change (1 = forward, -1 = back) for the mobile day crossfade,
  // by calendar position so wrapping Friday → next Monday still moves forward.
  const dayOrdinal = weekOffset * 7 + selectedDay;
  const prevDayOrdinalRef = useRef(dayOrdinal);
  const dayDirection = dayOrdinal >= prevDayOrdinalRef.current ? 1 : -1;
  useEffect(() => {
    prevDayOrdinalRef.current = dayOrdinal;
  }, [dayOrdinal]);
  const goToNextDay = () => {
    if (selectedDay < 5) {
      onSelectDay((selectedDay + 1) as DayOfWeek);
    } else {
      setWeekOffset((o) => o + 1);
      onSelectDay(1);
    }
  };
  const goToPreviousDay = () => {
    if (selectedDay > 1) {
      onSelectDay((selectedDay - 1) as DayOfWeek);
    } else {
      setWeekOffset((o) => o - 1);
      onSelectDay(5);
    }
  };
  const daySwipeHandlers = useHorizontalSwipe({
    onSwipeLeft: goToNextDay,
    onSwipeRight: goToPreviousDay,
  });
  const closeSemesterMenu = useCallback(() => setSemesterMenuOpen(false), []);
  const semesterMenuRef = useDismissable<HTMLDivElement>(semesterMenuOpen, closeSemesterMenu);

  useEffect(() => {
    setWeekOffset(0);
  }, [selectedSemester?.id]);

  const now = useNow();
  const isDesktop = useIsDesktop();
  const anyPanelOpen = useAnyPanelOpen();
  // "Pendências" is a mobile tab; on desktop the panel sits beside the weekly grid.
  const viewMode = isDesktop && selectedViewMode === "pending" ? "week" : selectedViewMode;
  const todayKey = toDateKey(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const hasSemester = Boolean(selectedSemester);
  const isArchived = selectedSemester?.isArchived ?? false;
  // The parity is a consequence of the date: weeks alternate from today's week.
  const viewedWeek = resolveViewedWeek(todayKey, weekParity, weekOffset);
  const viewedWeekParity = viewedWeek.parity;
  const weekRangeLabel = formatWeekRangeLabel(viewedWeek.mondayKey);
  const getDateKeyForDay = (day: DayOfWeek): string => viewedWeek.dateKeys[day - 1];
  const goToWeek = (offset: number) => setWeekOffset(offset);
  const goToToday = () => {
    setWeekOffset(0);
    const todayIsoDay = getIsoWeekday(now);
    if (todayIsoDay <= 5) onSelectDay(todayIsoDay as DayOfWeek);
  };
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const locationMap = new Map(locations.map((l) => [l.id, l]));

  const summary = computeWeeklySummary(classes, viewedWeekParity);
  const desktopGrid = computeDesktopTimeGrid(classes, viewedWeekParity);
  const mobileShiftSections = buildMobileShiftTimeline(desktopGrid.days[selectedDay]);
  // Vertical scale of the desktop grid; empty hours shrink when compacting.
  const timeAxis = buildTimeAxis({
    startHour: desktopGrid.gridStartHour,
    endHour: desktopGrid.gridEndHour,
    pxPerHour: DESKTOP_PIXELS_PER_HOUR,
    collapsedHeight: COLLAPSED_HOUR_PX,
    occupied: DAYS.flatMap((d) => [...desktopGrid.days[d].classes, ...desktopGrid.days[d].freeWindows]),
    compact: compactHours,
  });
  const gridTotalHeight = timeAxis.totalHeight;
  const placeOnAxis = (startTime: string, endTime: string, minHeight: number) => {
    const top = timeAxis.toPx(timeToMinutes(startTime));
    const bottom = timeAxis.toPx(timeToMinutes(endTime));
    return { topPx: top + 2, heightPx: Math.max(minHeight, bottom - top - 4) };
  };

  const weekDateKeys = viewedWeek.dateKeys;
  const examsByDate = groupExamsByDateKey(exams, weekDateKeys);
  const isTodayInView = weekDateKeys.includes(todayKey);
  const weekLoad = computeWeekLoad({
    classes: DAYS.flatMap((d) => desktopGrid.days[d].classes),
    windows: DAYS.flatMap((d, idx) =>
      desktopGrid.days[d].freeWindows.map((slot) => ({
        startTime: slot.startTime,
        endTime: slot.endTime,
        plannedMinutes: selectedSemester
          ? computeWindowOccupancy(
              slot.startTime,
              slot.endTime,
              getBlocksForWindow(freeWindowBlocks, {
                semesterId: selectedSemester.id,
                dayOfWeek: d,
                weekParity: viewedWeekParity,
                dateKey: weekDateKeys[idx],
                windowStart: slot.startTime,
                windowEnd: slot.endTime,
              }),
            ).occupiedMinutes
          : 0,
      })),
    ),
    examsCount: weekDateKeys.reduce((sum, key) => sum + (examsByDate.get(key)?.length ?? 0), 0),
  });
  const nowLineOffset =
    isTodayInView &&
    computeNowLineOffset(nowMinutes, desktopGrid.gridStartHour, desktopGrid.gridEndHour, 1) !== null
      ? timeAxis.toPx(nowMinutes)
      : null;
  const isPast = (dateKey: string, endTime: string) =>
    isSessionPast(dateKey, endTime, todayKey, nowMinutes);
  const handleOpenExam = (exam: Exam) => {
    if (!isArchived) onOpenExamModal?.(exam);
  };
  const parityShortLabel = viewedWeekParity === "week_a" ? "Sem A" : "Sem B";
  const parityLongLabel = viewedWeekParity === "week_a" ? "Semana A" : "Semana B";

  const pendings = computeGradePendings({
    reviews,
    topics,
    subjects,
    exams,
    blocks: freeWindowBlocks,
    weekMondayKey: viewedWeek.mondayKey,
    todayKey,
  });
  const pendingCount = pendings.unscheduled.length;
  const reviewMap = new Map(reviews.map((r) => [r.id, r]));
  const canDropReviews = Boolean(onScheduleReviewAtWindow) && !isArchived && isDesktop;

  const togglePanel = () => {
    setPanelOpen((open) => {
      try {
        window.localStorage.setItem(PANEL_STORAGE_KEY, open ? "hidden" : "visible");
      } catch {
        // Ignore storage errors in restricted contexts
      }
      return !open;
    });
  };

  const toggleCompactHours = () => {
    setCompactHours((on) => {
      try {
        window.localStorage.setItem(COMPACT_STORAGE_KEY, on ? "off" : "on");
      } catch {
        // Ignore storage errors in restricted contexts
      }
      return !on;
    });
  };

  const endReviewDrag = () => {
    setDraggingReviewId(null);
    setDropTargetKey(null);
  };

  // Class cards: contextual action, attendance and the desktop hover preview.
  const describeClassCard = (cls: ClassSession, dateKey: string) => {
    const location = cls.locationId ? locationMap.get(cls.locationId) : undefined;
    const attendanceStatus = getAttendanceForOccurrence(classAttendance, cls.id, dateKey);
    const locationLink = getLocationMapsLink(location);
    return {
      attendanceStatus,
      locationLink,
      isPast: isPast(dateKey, cls.endTime),
      action: resolveClassCardAction({
        dateKey,
        todayKey,
        nowMinutes,
        startTime: cls.startTime,
        isPractice: cls.classType === "practice",
        attendanceStatus,
        hasLocationLink: locationLink !== null,
        isReadOnly: isArchived,
      }),
    };
  };
  const { getTriggerProps, preview: classPreview } = useClassHoverPreview(
    isDesktop && viewMode === "week" && draggingReviewId === null && !anyPanelOpen,
  );
  const getPreviewProps = (cls: ClassSession, dateKey: string) => {
    const subject = subjectMap.get(cls.subjectId);
    const location = cls.locationId ? locationMap.get(cls.locationId) : undefined;
    const stats = computeSubjectAttendanceStats(subject, classAttendance);
    const isPractice = cls.classType === "practice";
    const frequency =
      cls.frequency === "weekly"
        ? "semanal"
        : `quinzenal (${cls.frequency === "week_a" ? "Semana A" : "Semana B"})`;
    return getTriggerProps(`${cls.id}-${dateKey}`, {
      subjectName: subject?.name ?? "Disciplina",
      whenLabel: `${getWeekdayName(cls.dayOfWeek)}, ${formatShortPtDate(dateKey)} · ${cls.startTime} – ${cls.endTime}`,
      typeLabel: `${isPractice ? "Prática" : "Teórica"} ${frequency}`,
      groupLabel: cls.groupLabel,
      locationName: location?.name ?? (cls.roomOrObs || "Local a definir"),
      locationAddress: location?.address ?? "",
      professor: cls.professorOverride || subject?.professor || "A definir",
      attendanceStatus: getAttendanceForOccurrence(classAttendance, cls.id, dateKey),
      allowanceLabel: describeAbsenceAllowance(stats),
      allowanceVariant: stats.statusVariant,
      absencesLabel: `${stats.absences} de ${stats.maxAbsences} faltas usadas`,
    });
  };

  const pendingsPanel = (canDrag: boolean) => (
    <GradePendingsPanel
      pendings={pendings}
      weekRangeLabel={weekRangeLabel}
      isReadOnly={isArchived}
      canDrag={canDrag && canDropReviews}
      onToggleReview={onToggleReview}
      onAutoSchedule={onScheduleReviewInWindow}
      onOpenExam={handleOpenExam}
      onPlanExamPrep={onPlanExamPrep}
      onDragReviewStart={setDraggingReviewId}
      onDragReviewEnd={endReviewDrag}
    />
  );

  // Desktop shortcuts: T (today), ←/→ (previous/next week), N (new class).
  const shortcutsEnabled = isDesktop && hasSemester && !anyPanelOpen && !semesterMenuOpen;
  useEffect(() => {
    if (!shortcutsEnabled) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat) return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      if (isEditableTarget(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === "n" && !isArchived) {
        event.preventDefault();
        onOpenAddClass();
        return;
      }
      if (viewMode !== "week") return;
      if (key === "t") {
        event.preventDefault();
        setWeekOffset(0);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        setWeekOffset((o) => o - 1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setWeekOffset((o) => o + 1);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [shortcutsEnabled, viewMode, isArchived, onOpenAddClass]);

  // Bring the "now" line into view once per visit to the weekly grid (desktop only).
  const nowLineRef = useRef<HTMLDivElement>(null);
  const hasAutoScrolledRef = useRef(false);
  const showsNowLine = nowLineOffset !== null && viewMode === "week" && isDesktop;
  useEffect(() => {
    if (!showsNowLine || hasAutoScrolledRef.current) return;
    const el = nowLineRef.current;
    if (!el) return;
    hasAutoScrolledRef.current = true;
    const rect = el.getBoundingClientRect();
    if (rect.top >= 0 && rect.bottom <= window.innerHeight) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
  }, [showsNowLine]);

  return (
    <div className="flex flex-col min-h-screen">
      {/* Header Mobile (< lg) */}
      <header className="lg:hidden px-page-margin pt-xl pb-md flex items-center justify-between gap-md relative">
        <div ref={semesterMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setSemesterMenuOpen((o) => !o)}
            aria-label="Selecionar período acadêmico"
            aria-expanded={semesterMenuOpen}
            className="inline-flex items-center gap-xs min-h-[40px] font-headline text-headline-lg text-on-surface rounded-md transition-opacity duration-120 ease-out hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span>{selectedSemester?.shortName ?? "Selecionar"}</span>
            <ChevronDown
              className="w-4 h-4 text-on-surface-secondary shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>

          {semesterMenuOpen ? (
            <div
              role="menu"
              className="absolute left-0 top-10 z-30 w-60 bg-surface-card border border-outline rounded-lg shadow-[0_8px_24px_rgba(15,23,42,0.12)] py-xs"
            >
              {semesters.map((sem) => (
                <button
                  key={sem.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onSelectSemester(sem.id);
                    setSemesterMenuOpen(false);
                  }}
                  className={`w-full text-left px-md py-sm flex items-center justify-between gap-sm font-body text-body-md hover:bg-surface-subtle ${
                    sem.id === selectedSemester?.id ? "text-primary font-medium" : "text-on-surface"
                  }`}
                >
                  <span className="truncate">{sem.name}</span>
                  {sem.isArchived ? (
                    <span className="font-label text-label-sm text-on-surface-muted">Arquivo</span>
                  ) : sem.isActive ? (
                    <span className="font-label text-label-sm text-on-practice-container">Ativo</span>
                  ) : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-sm">
          {hasSemester && !isArchived ? (
            <button
              type="button"
              onClick={onOpenAddClass}
              aria-label="Adicionar aula"
              className="inline-flex items-center justify-center w-10 h-10 bg-surface-card text-on-surface-secondary border border-outline rounded-md shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors duration-120 ease-out hover:bg-surface-subtle hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Plus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </header>

      {/* Header iPad / Desktop (lg:) */}
      <header className="hidden lg:flex px-xl pt-xl pb-lg items-center justify-between gap-md">
        <div className="flex flex-col gap-xs">
          <h1 className="font-headline text-headline-lg text-on-surface">
            {viewMode === "month" ? "Grade Mensal" : "Grade Semanal"}
          </h1>
          {selectedSemester ? (
            <p className="font-label text-label-md text-on-surface-secondary tabular-nums" aria-live="polite">
              {viewMode === "week" ? (
                <>
                  <span className="text-on-surface">{weekRangeLabel}</span> · {parityLongLabel} ·{" "}
                </>
              ) : null}
              Turma {selectedSemester.code} · {selectedSemester.subgroup}
            </p>
          ) : null}
        </div>

        <div className="flex items-center gap-md">
          <SegmentedControl
            options={DESKTOP_VIEW_TABS}
            value={viewMode === "month" ? "month" : "week"}
            onChange={setViewMode}
            layoutId="schedule-seg-1"
            ariaLabel="Alternar modo de visualização"
          />

          {viewMode === "week" && hasSemester ? (
            <WeekNavigator
              layout="toolbar"
              rangeLabel={weekRangeLabel}
              parityLabel={parityLongLabel}
              isAnchorWeek={viewedWeek.isAnchorWeek}
              onPrevious={() => goToWeek(weekOffset - 1)}
              onNext={() => goToWeek(weekOffset + 1)}
              onToday={goToToday}
            />
          ) : null}

          {viewMode === "week" && hasSemester ? (
            <button
              type="button"
              onClick={toggleCompactHours}
              aria-pressed={compactHours}
              aria-label="Recolher horários vazios"
              title={compactHours ? "Mostrar todos os horários" : "Recolher horários vazios"}
              className={`inline-flex items-center justify-center w-9 h-9 shrink-0 border rounded-md transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                compactHours
                  ? "bg-primary-container border-primary/40 text-primary"
                  : "bg-surface-card border-outline text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface"
              }`}
            >
              <FoldVertical className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          ) : null}

          {viewMode === "week" && hasSemester ? (
            <button
              type="button"
              onClick={togglePanel}
              aria-pressed={panelOpen}
              aria-label={panelOpen ? "Ocultar pendências" : "Mostrar pendências"}
              title={panelOpen ? "Ocultar pendências" : "Mostrar pendências"}
              className={`relative inline-flex items-center justify-center w-9 h-9 shrink-0 border rounded-md transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                panelOpen
                  ? "bg-primary-container border-primary/40 text-primary"
                  : "bg-surface-card border-outline text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface"
              }`}
            >
              <ListTodo className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              {!panelOpen && pendingCount > 0 ? (
                <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-warning" aria-hidden="true" />
              ) : null}
            </button>
          ) : null}

          {hasSemester && !isArchived ? (
            <button
              type="button"
              onClick={onOpenAddClass}
              aria-keyshortcuts="N"
              title="Nova aula (N)"
              className="inline-flex items-center gap-xs px-md py-sm bg-primary text-on-primary rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Plus className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Nova aula</span>
            </button>
          ) : null}
        </div>
      </header>

      <main className="flex-1 overflow-x-clip px-page-margin pb-[calc(6rem+env(safe-area-inset-bottom,0px))] lg:px-xl lg:pb-xl flex flex-col gap-lg">
        {!selectedSemester ? (
          <section
            aria-label="Nenhum período cadastrado"
            className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-page-margin lg:p-xl flex flex-col gap-md"
          >
            <div className="flex flex-col gap-xs">
              <h2 className="font-title text-title-md text-on-surface">
                Nenhum período cadastrado para exibir a grade
              </h2>
              <p className="font-body text-body-md text-on-surface-secondary max-w-[560px]">
                Crie um período acadêmico manualmente ou importe sua grade horária para começar a
                organizar suas aulas e checklists.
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
        {isArchived ? (
          <div
            role="status"
            className="bg-surface-subtle border border-outline rounded-md px-md py-sm flex items-center gap-sm text-on-surface-secondary"
          >
            <Lock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="font-label text-label-md">
              Período arquivado · Visualização somente leitura
            </span>
          </div>
        ) : null}

        {/* Mobile: Modo Semana | Mês | Pendências (< lg) */}
        <SegmentedControl
          options={MOBILE_VIEW_TABS.map((tab) => ({
            id: tab.id,
            label:
              tab.id === "pending" && pendingCount > 0 ? (
                <span className="inline-flex items-center gap-xs">
                  {tab.label}
                  <span className="min-w-5 h-5 px-1 inline-flex items-center justify-center rounded-full bg-warning-container text-warning font-label text-label-sm tabular-nums">
                    {pendingCount}
                  </span>
                </span>
              ) : (
                tab.label
              ),
          }))}
          value={viewMode}
          onChange={setViewMode}
          layoutId="schedule-seg-3"
          ariaLabel="Alternar visualização"
          layout="fill"
          className="lg:hidden"
        />

        {viewMode === "month" ? (
          <MonthlyScheduleView
            semester={selectedSemester}
            classes={classes}
            subjects={subjects}
            locations={locations}
            exams={exams}
            freeWindowBlocks={freeWindowBlocks}
            reviews={reviews}
            topics={topics}
            isReadOnly={isArchived}
            onOpenClassDetail={onOpenClassDetail}
            onOpenExamModal={(ex) => {
              onOpenExamModal?.(ex);
            }}
            onPlanExamPrep={(ex) => {
              if (onPlanExamPrep) {
                onPlanExamPrep(ex);
              } else {
                onOpenExamModal?.(ex);
              }
            }}
            onOpenWindowPlanner={onOpenWindowPlanner}
            onToggleReview={onToggleReview}
            onScheduleReviewInWindow={onScheduleReviewInWindow}
            onJumpToWeekDay={(day, dateKey) => {
              setWeekOffset(computeWeekOffsetForDate(todayKey, dateKey));
              onSelectDay(day);
              setViewMode("week");
            }}
          />
        ) : viewMode === "pending" ? (
          <section aria-label="Pendências" className="lg:hidden flex flex-col gap-md">
            <WeekNavigator
              layout="bar"
              rangeLabel={weekRangeLabel}
              parityLabel={parityLongLabel}
              isAnchorWeek={viewedWeek.isAnchorWeek}
              onPrevious={() => goToWeek(weekOffset - 1)}
              onNext={() => goToWeek(weekOffset + 1)}
              onToday={goToToday}
            />
            {pendingsPanel(false)}
          </section>
        ) : (
          <>
        {/* Mobile: Filtros de Semana A/B e Dia Único (< lg) */}
        <section aria-label="Filtros da grade semanal" className="lg:hidden flex flex-col gap-md">
          <WeekNavigator
            layout="bar"
            rangeLabel={weekRangeLabel}
            parityLabel={parityLongLabel}
            isAnchorWeek={viewedWeek.isAnchorWeek}
            onPrevious={() => goToWeek(weekOffset - 1)}
            onNext={() => goToWeek(weekOffset + 1)}
            onToday={goToToday}
          />

          <div role="tablist" aria-label="Dias da semana" className="grid grid-cols-5 gap-sm">
            {DAYS.map((day, idx) => {
              const selected = selectedDay === day;
              const dateKey = weekDateKeys[idx];
              const isToday = dateKey === todayKey;
              const hasExam = (examsByDate.get(dateKey)?.length ?? 0) > 0;
              const dayClasses = desktopGrid.days[day].classes;
              const loadDots = dayClasses.slice(0, 4);
              return (
                <button
                  key={day}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-label={`${getWeekdayName(day)}, ${formatShortPtDate(dateKey)}${isToday ? " (hoje)" : ""}${hasExam ? ", com prova" : ""}, ${dayClasses.length === 0 ? "sem aulas" : dayClasses.length === 1 ? "1 aula" : `${dayClasses.length} aulas`}`}
                  onClick={() => onSelectDay(day)}
                  className={`relative py-xs min-h-[60px] rounded-md flex flex-col items-center justify-center gap-[2px] transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                    selected
                      ? "z-10 border border-transparent text-on-primary"
                      : isToday
                        ? "bg-primary-container border border-primary/40 text-primary hover:bg-surface-subtle"
                        : "bg-surface-card border border-outline text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface"
                  }`}
                >
                  {selected ? (
                    <SlidingPill
                      layoutId="schedule-day-pill"
                      className="-inset-px rounded-md bg-primary shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                    />
                  ) : null}
                  <span className="relative font-label text-label-sm uppercase tracking-wider">
                    {getWeekdayShortLabel(day)}
                  </span>
                  <span
                    className={`relative font-title text-title-md tabular-nums ${
                      selected ? "text-on-primary" : isToday ? "text-primary" : "text-on-surface"
                    }`}
                  >
                    {getDayOfMonth(dateKey)}
                  </span>
                  <span className="relative flex items-center gap-[3px] h-1.5" aria-hidden="true">
                    {loadDots.map((cls) => (
                      <span
                        key={cls.id}
                        className={`w-1 h-1 rounded-full ${
                          selected
                            ? "bg-on-primary/80"
                            : cls.classType === "practice"
                              ? "bg-practice"
                              : "bg-theory"
                        }`}
                      />
                    ))}
                  </span>
                  {hasExam ? (
                    <span
                      className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full ${
                        selected ? "bg-on-primary" : "bg-warning"
                      }`}
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </section>

        {/* Mobile: Visão do Dia Selecionado (< lg) */}
        <section
          aria-labelledby="selected-day-heading"
          className="lg:hidden min-w-0 flex flex-col gap-md touch-pan-y"
          {...daySwipeHandlers}
        >
          <div className="flex items-center justify-between">
            <h2 id="selected-day-heading" className="font-title text-title-md text-on-surface">
              {getWeekdayName(selectedDay)}
              <span className="ml-sm font-label text-label-md text-on-surface-secondary tabular-nums">
                {formatShortPtDate(getDateKeyForDay(selectedDay))}
              </span>
            </h2>
            {selectedSemester ? (
              <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                {selectedSemester.code} · {selectedSemester.subgroup}
              </span>
            ) : null}
          </div>

          <m.div
            key={`${selectedDay}-${viewedWeek.mondayKey}`}
            className="min-w-0 flex flex-col gap-md"
            initial={{ opacity: 0, x: 12 * dayDirection }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.18, ease: EASE_CLINICAL }}
          >
            {(examsByDate.get(getDateKeyForDay(selectedDay)) ?? []).length > 0 ? (
              <div className="min-w-0 flex flex-col gap-sm">
                <span className="font-label text-label-sm text-on-surface-secondary uppercase tracking-wider">
                  Dia todo
                </span>
                {(examsByDate.get(getDateKeyForDay(selectedDay)) ?? []).map((exam) => (
                  <ExamChip
                    key={exam.id}
                    exam={exam}
                    subjectName={subjectMap.get(exam.subjectId)?.name}
                    readOnly={isArchived}
                    onOpen={handleOpenExam}
                    size="comfortable"
                  />
                ))}
              </div>
            ) : null}
            {mobileShiftSections.map((section) => (
              <div key={section.shift} className="min-w-0 flex flex-col gap-sm">
                <span className="font-label text-label-sm text-on-surface-secondary uppercase tracking-wider">
                  {section.shift}
                </span>

                {section.items.map((item) => {
                  if (item.kind === "free") {
                    const slot = item.slot;
                    const mobileDateKey = getDateKeyForDay(selectedDay);
                    const plannedBlocks = selectedSemester
                      ? getBlocksForWindow(freeWindowBlocks, {
                          semesterId: selectedSemester.id,
                          dayOfWeek: selectedDay,
                          weekParity: viewedWeekParity,
                          dateKey: mobileDateKey,
                          windowStart: slot.startTime,
                          windowEnd: slot.endTime,
                        })
                      : [];
                    const occupancy = computeWindowOccupancy(
                      slot.startTime,
                      slot.endTime,
                      plannedBlocks,
                    );

                    return (
                      <article
                        key={slot.id}
                        className={`min-w-0 overflow-hidden bg-study-window-container border border-dashed border-outline-dashed rounded-lg p-page-margin flex flex-col gap-md transition-opacity duration-120 ease-out ${
                          isPast(mobileDateKey, slot.endTime) ? "opacity-60" : ""
                        }`}
                      >
                        <div className="flex items-start justify-between gap-sm">
                          <div className="flex flex-col gap-xs">
                            <span className="font-label text-label-md text-on-surface-secondary tabular-nums">
                              {slot.startTime} – {slot.endTime}
                            </span>
                            <h3 className="font-title text-title-md text-on-surface">
                              Janela Livre
                            </h3>
                          </div>
                          <span
                            role="status"
                            className="shrink-0 inline-flex items-center px-sm py-xs rounded-full bg-surface-card border border-outline text-on-surface-secondary font-label text-label-sm tabular-nums"
                          >
                            {plannedBlocks.length > 0
                              ? occupancy.freeMinutes > 0
                                ? `${formatMinutesBrief(occupancy.freeMinutes)} livres`
                                : "Turno planejado"
                              : `${formatMinutesBrief(slot.durationMinutes)} livres`}
                          </span>
                        </div>

                        {plannedBlocks.length > 0 ? (
                          <OccupancyBar summary={summarizeWindowOccupancy(occupancy)} />
                        ) : null}

                        {plannedBlocks.length > 0 ? (
                          <ul className="min-w-0 flex flex-col gap-xs">
                            {plannedBlocks.map((b) => {
                              const isDone = isBlockCompletedOnDate(b, mobileDateKey);
                              return (
                                <li
                                  key={b.id}
                                  className="min-w-0 bg-surface-card border border-outline rounded-md px-sm py-xs flex items-center justify-between gap-sm"
                                >
                                  <div className="flex items-center gap-xs min-w-0 flex-1">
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
                                  </div>
                                  {isDone ? (
                                    <Check className="w-3.5 h-3.5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
                                  ) : null}
                                </li>
                              );
                            })}
                          </ul>
                        ) : (
                          <p className="font-body text-body-md text-on-surface-secondary text-pretty">
                            Horário livre para estudo, revisões ou atividades pessoais.
                          </p>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            onOpenWindowPlanner({
                              dayOfWeek: selectedDay,
                              dateKey: mobileDateKey,
                              weekParity: viewedWeekParity,
                              startTime: slot.startTime,
                              endTime: slot.endTime,
                              shiftLabel: slot.shiftLabel,
                            })
                          }
                          className="w-full inline-flex items-center justify-center gap-xs px-page-margin py-sm min-h-[40px] bg-surface-card text-on-surface border border-outline rounded-md font-label text-body-medium transition-colors duration-120 ease-out hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <CalendarPlus
                            className="w-4 h-4 text-primary shrink-0"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>
                            {plannedBlocks.length > 0 ? "Gerenciar blocos da janela" : "Planejar janela"}
                          </span>
                        </button>
                      </article>
                    );
                  }

                  const cls = item.classSession;
                  const subject = subjectMap.get(cls.subjectId);
                  const location = cls.locationId ? locationMap.get(cls.locationId) : undefined;
                  const isPractice = cls.classType === "practice";
                  const isFortnightly = isFortnightlyClass(cls.frequency);
                  const prof = cls.professorOverride || subject?.professor || "A definir";
                  const freqLabel =
                    cls.frequency === "weekly"
                      ? isPractice
                        ? "Prática Semanal"
                        : "Teórica Semanal"
                      : isPractice
                        ? "Prática Quinzenal"
                        : "Teórica Quinzenal";
                  const weekSuffix =
                    cls.frequency === "week_a"
                      ? " (Semana A)"
                      : cls.frequency === "week_b"
                        ? " (Semana B)"
                        : "";

                  const mobileClassDateKey = getDateKeyForDay(cls.dayOfWeek);
                  const card = describeClassCard(cls, mobileClassDateKey);

                  return (
                    <div
                      key={cls.id}
                      className={`w-full rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex transition-[color,background-color,border-color,opacity] duration-120 ease-out ${
                        card.isPast && card.action !== "attendance" ? "opacity-60" : ""
                      } ${getClassCardClasses({ isPractice, isFortnightly })}`}
                    >
                      {!isFortnightly ? (
                        <div
                          className={`w-[3px] shrink-0 ${isPractice ? "bg-practice" : "bg-theory"}`}
                          aria-hidden="true"
                        />
                      ) : null}
                      <div className="flex-1 min-w-0 flex flex-col">
                      <button
                        type="button"
                        onClick={() => onOpenClassDetail(cls, mobileClassDateKey)}
                        className="p-page-margin flex-1 text-left flex flex-col gap-sm min-w-0 rounded-lg transition-transform duration-120 ease-out active:scale-[0.99] motion-reduce:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                      >
                        <div className="flex items-center justify-between gap-sm">
                          <span className="inline-flex items-center gap-xs font-label text-label-md text-on-surface-secondary tabular-nums">
                            {cls.startTime} – {cls.endTime}
                            {card.attendanceStatus ? (
                              <AttendanceMark status={card.attendanceStatus} />
                            ) : null}
                          </span>
                          <span
                            className={`inline-flex items-center px-sm py-xs rounded-full font-label text-label-sm ${getClassBadgeClasses(
                              isPractice,
                              isFortnightly,
                            )}`}
                          >
                            {freqLabel}
                          </span>
                        </div>

                        <div className="flex flex-col gap-xs min-w-0">
                          <h3 className="font-title text-title-md text-on-surface line-clamp-2 break-words">
                            {subject?.name ?? "Disciplina"}
                          </h3>
                          <p className="font-label text-label-sm text-on-surface-secondary uppercase tracking-wider truncate">
                            {cls.groupLabel} • {freqLabel}
                            {weekSuffix}
                          </p>
                        </div>

                        <div className="flex flex-col gap-xs pt-xs border-t border-outline">
                          <div className="flex items-center gap-xs text-on-surface-secondary">
                            <MapPin
                              className="w-3.5 h-3.5 shrink-0"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            <span className="font-body text-body-md text-on-surface-secondary truncate">
                              {location?.name ?? cls.roomOrObs}
                            </span>
                          </div>
                          <div className="flex items-center gap-xs text-on-surface-secondary">
                            <User
                              className="w-3.5 h-3.5 shrink-0"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            <span className="font-body text-body-md text-on-surface-secondary truncate">
                              Prof. {prof}
                            </span>
                          </div>
                        </div>
                      </button>
                      {card.action ? (
                        <div className="px-page-margin pb-page-margin">
                          <ClassCardActionBar
                            action={card.action}
                            size="comfortable"
                            subjectName={subject?.name ?? "Disciplina"}
                            locationLink={card.locationLink}
                            onSetAttendance={(status) => onSetAttendance?.(cls, mobileClassDateKey, status)}
                            onCreateFieldNote={() => onCreateFieldNote?.(cls)}
                          />
                        </div>
                      ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </m.div>
        </section>

        {/* iPad / Desktop: Grade Semanal por Horário de 5 Colunas (lg:) */}
        <div
          className={`hidden lg:grid gap-lg items-start ${
            panelOpen ? "lg:grid-cols-[minmax(0,1fr)_272px]" : "lg:grid-cols-1"
          }`}
        >
        <section aria-label="Grade semanal completa por horário" className="min-w-0 flex flex-col gap-sm">
          <div className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col">
          {/* Cabeçalho das Colunas: chip da semana + dia com data */}
          <div className="flex border-b border-outline">
            <div className="w-[56px] shrink-0 flex items-end justify-center pb-sm border-r border-outline/70 bg-surface">
              <span
                title={parityLongLabel}
                className="px-1.5 py-[2px] rounded-full border border-outline bg-surface-card font-label text-[10px] leading-[13px] text-on-surface-secondary uppercase tracking-wider whitespace-nowrap"
              >
                {parityShortLabel}
              </span>
            </div>
            <div className="flex-1 grid grid-cols-5 min-w-0">
              {DAYS.map((day, idx) => {
                const dateKey = weekDateKeys[idx];
                const isToday = dateKey === todayKey;
                return (
                  <div
                    key={day}
                    className={`relative flex flex-col items-center gap-[2px] pt-sm pb-sm ${
                      isToday ? "bg-primary-container/40" : ""
                    }`}
                  >
                    <span
                      className={`font-title text-[22px] leading-[26px] font-semibold tabular-nums ${
                        isToday ? "text-primary" : "text-on-surface"
                      }`}
                    >
                      {getDayOfMonth(dateKey)}
                    </span>
                    <span
                      className={`font-label text-label-sm uppercase tracking-wider ${
                        isToday ? "text-primary" : "text-on-surface-secondary"
                      }`}
                    >
                      {getWeekdayShortLabel(day)}
                      {isToday ? <span className="sr-only"> (hoje)</span> : null}
                    </span>
                    {isToday ? (
                      <span
                        className="absolute left-0 right-0 -bottom-px h-[2px] bg-primary"
                        aria-hidden="true"
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Linha "Dia todo": provas da semana */}
          <div className="flex border-b border-outline">
            <div className="w-[56px] shrink-0 flex items-center justify-end pr-2 border-r border-outline/70 bg-surface font-label text-[10px] leading-[13px] text-on-surface-secondary text-right">
              Dia todo
            </div>
            <div className="flex-1 grid grid-cols-5 divide-x divide-outline/60 min-w-0">
              {DAYS.map((day, idx) => {
                const dateKey = weekDateKeys[idx];
                const dayExams = examsByDate.get(dateKey) ?? [];
                return (
                  <div
                    key={day}
                    className={`min-w-0 min-h-[36px] p-1 flex flex-col gap-1 ${
                      dateKey === todayKey ? "bg-primary-container/40" : ""
                    }`}
                  >
                    {dayExams.map((exam) => (
                      <ExamChip
                        key={exam.id}
                        exam={exam}
                        subjectName={subjectMap.get(exam.subjectId)?.name}
                        readOnly={isArchived}
                        onOpen={handleOpenExam}
                        size="compact"
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Corpo da Grade por Horário */}
          <div className="flex">
            {/* Eixo de Horas à Esquerda */}
            <div
              className="w-[56px] shrink-0 relative bg-surface border-r border-outline/70 select-none"
              style={{ height: `${gridTotalHeight}px` }}
            >
              {timeAxis.rows.map((row) => (
                <div
                  key={row.hour}
                  className={`absolute left-0 right-0 pr-2 text-right font-label tabular-nums ${
                    nowLineOffset !== null && Math.abs(row.top + 10 - nowLineOffset) < 14
                      ? "opacity-0"
                      : ""
                  } ${
                    row.collapsed
                      ? "text-[10px] leading-[13px] text-on-surface-muted"
                      : "text-label-sm text-on-surface-secondary"
                  }`}
                  style={{ top: `${row.top + (row.collapsed ? 3 : 4)}px` }}
                >
                  {String(row.hour).padStart(2, "0")}:00
                </div>
              ))}
              {nowLineOffset !== null ? (
                <div
                  className="absolute right-1 z-10 -translate-y-1/2 px-1 py-[1px] rounded-sm bg-primary text-on-primary font-label text-[10px] leading-[13px] tabular-nums"
                  style={{ top: `${nowLineOffset}px` }}
                  aria-hidden="true"
                >
                  {String(now.getHours()).padStart(2, "0")}:{String(now.getMinutes()).padStart(2, "0")}
                </div>
              ) : null}
            </div>

            {/* 5 Colunas dos Dias com Linhas Horizontais por Hora */}
            <div
              className="flex-1 grid grid-cols-5 divide-x divide-outline/60 relative min-w-0"
              style={{ height: `${gridTotalHeight}px` }}
            >
              {/* Fundo da coluna de hoje + linhas horizontais sutis de hora em hora */}
              <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                {isTodayInView ? (
                  <div
                    className="absolute inset-y-0 w-1/5 bg-primary-container/40"
                    style={{ left: `${weekDateKeys.indexOf(todayKey) * 20}%` }}
                  />
                ) : null}
                {timeAxis.rows.map((row, idx) => (
                  <div
                    key={row.hour}
                    className={`absolute left-0 right-0 ${idx === 0 ? "" : "border-t border-outline/60"} ${
                      row.collapsed ? "bg-surface-subtle/70" : ""
                    }`}
                    style={{ top: `${row.top}px`, height: `${row.height}px` }}
                  />
                ))}
              </div>

              {DAYS.map((day, columnIndex) => {
                const daySchedule = desktopGrid.days[day];
                const dayDateKey = getDateKeyForDay(day);
                const enterDelay = (itemIndex: number) =>
                  ({ "--enter-delay": `${columnIndex * 30 + itemIndex * 25}ms` }) as CSSProperties;

                return (
                  <div key={`${viewedWeek.mondayKey}-${day}`} className="relative h-full min-w-0">
                    {/* Linha do horário atual */}
                    {dayDateKey === todayKey && nowLineOffset !== null ? (
                      <div
                        ref={nowLineRef}
                        role="img"
                        aria-label={`Agora, ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`}
                        className="pointer-events-none absolute left-0 right-0 z-20 h-0 border-t-2 border-primary"
                        style={{ top: `${nowLineOffset}px` }}
                      >
                        <span className="absolute -left-[5px] -top-[6px] w-[10px] h-[10px] rounded-full bg-primary" />
                      </div>
                    ) : null}

                    {/* Janelas Livres da Coluna */}
                    {daySchedule.freeWindows.map((slot, slotIndex) => {
                      const { topPx, heightPx } = placeOnAxis(slot.startTime, slot.endTime, 44);
                      const slotBlocks = selectedSemester
                        ? getBlocksForWindow(freeWindowBlocks, {
                            semesterId: selectedSemester.id,
                            dayOfWeek: day,
                            weekParity: viewedWeekParity,
                            dateKey: dayDateKey,
                            windowStart: slot.startTime,
                            windowEnd: slot.endTime,
                          })
                        : [];
                      const occ = computeWindowOccupancy(
                        slot.startTime,
                        slot.endTime,
                        slotBlocks,
                      );
                      const maxVisibleBlocks = heightPx >= 180 ? 3 : heightPx >= 115 ? 2 : 1;
                      const windowContext: FreeWindowContext = {
                        dayOfWeek: day,
                        dateKey: dayDateKey,
                        weekParity: viewedWeekParity,
                        startTime: slot.startTime,
                        endTime: slot.endTime,
                        shiftLabel: slot.shiftLabel,
                      };
                      const slotPast = isPast(dayDateKey, slot.endTime);
                      const dropKey = `${dayDateKey}-${slot.id}`;
                      const acceptsDrop = draggingReviewId !== null && canDropReviews && !slotPast;
                      const isDropTarget = acceptsDrop && dropTargetKey === dropKey;

                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => onOpenWindowPlanner(windowContext)}
                          onDragOver={
                            acceptsDrop
                              ? (event) => {
                                  event.preventDefault();
                                  event.dataTransfer.dropEffect = "copy";
                                  if (dropTargetKey !== dropKey) setDropTargetKey(dropKey);
                                }
                              : undefined
                          }
                          onDragLeave={
                            acceptsDrop
                              ? () => setDropTargetKey((k) => (k === dropKey ? null : k))
                              : undefined
                          }
                          onDrop={
                            acceptsDrop
                              ? (event) => {
                                  event.preventDefault();
                                  const reviewId =
                                    event.dataTransfer.getData(REVIEW_DRAG_TYPE) || draggingReviewId;
                                  const review = reviewId ? reviewMap.get(reviewId) : undefined;
                                  endReviewDrag();
                                  if (review) void onScheduleReviewAtWindow?.(review, windowContext);
                                }
                              : undefined
                          }
                          style={{ top: `${topPx}px`, height: `${heightPx}px`, ...enterDelay(slotIndex) }}
                          className={`grid-card-enter absolute left-1.5 right-1.5 text-left border rounded-md p-2 flex flex-col justify-between gap-1 overflow-hidden transition-[color,background-color,border-color,box-shadow,opacity,transform] duration-120 ease-out active:scale-[0.99] motion-reduce:active:scale-100 hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                            isDropTarget
                              ? "z-10 bg-primary-container border-solid border-primary ring-2 ring-primary/30"
                              : acceptsDrop
                                ? "bg-primary-container/50 border-dashed border-primary/60"
                                : "bg-study-window-container/60 border-dashed border-outline-dashed hover:border-primary/50 hover:bg-surface-subtle"
                          } ${slotPast ? "opacity-60" : ""} ${acceptsDrop ? "*:pointer-events-none" : ""}`}
                        >
                          {slotBlocks.length === 0 ? (
                            <>
                              <div className="min-w-0">
                                <span className="block font-label text-label-sm text-on-surface-secondary tabular-nums">
                                  {slot.startTime} – {slot.endTime}
                                </span>
                                <p className="font-body text-body-medium text-on-surface truncate mt-0.5">
                                  Janela Livre
                                </p>
                              </div>
                              <OccupancyBar summary={summarizeWindowOccupancy(occ)} />
                            </>
                          ) : (
                            <div className="flex flex-col gap-1 min-w-0 overflow-hidden">
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-label text-[11px] leading-[14px] text-on-surface-secondary tabular-nums truncate">
                                  {slot.startTime} – {slot.endTime}
                                </span>
                                <span className="shrink-0 px-1.5 py-[1px] rounded bg-surface-card border border-outline font-label text-[10px] leading-[13px] text-primary tabular-nums">
                                  {occ.freeMinutes > 0
                                    ? `${formatMinutesBrief(occ.freeMinutes)} livres`
                                    : "Planejado"}
                                </span>
                              </div>
                              <div
                                className="h-1 w-full shrink-0 rounded-full bg-outline/70 overflow-hidden"
                                aria-hidden="true"
                              >
                                <div
                                  className="h-full rounded-full bg-primary"
                                  style={{ width: `${summarizeWindowOccupancy(occ).percent}%` }}
                                />
                              </div>
                              {slotBlocks.slice(0, maxVisibleBlocks).map((b) => {
                                const isDone = isBlockCompletedOnDate(b, dayDateKey);
                                return (
                                  <div
                                    key={b.id}
                                    className="flex items-center gap-1 min-w-0 bg-surface-card/90 border border-outline/80 rounded px-1.5 py-0.5"
                                  >
                                    <FreeBlockCategoryIcon
                                      category={b.category}
                                      className="w-3 h-3 text-primary shrink-0"
                                    />
                                    <span className="font-label text-[11px] leading-[14px] text-on-surface-secondary tabular-nums shrink-0">
                                      {b.startTime}
                                    </span>
                                    <span
                                      className={`font-label text-[11px] leading-[14px] truncate ${
                                        isDone
                                          ? "line-through text-on-surface-secondary"
                                          : "text-on-surface"
                                      }`}
                                    >
                                      {b.title}
                                    </span>
                                  </div>
                                );
                              })}
                              {slotBlocks.length > maxVisibleBlocks ? (
                                <span className="font-label text-[10px] text-on-surface-secondary tabular-nums">
                                  +{slotBlocks.length - maxVisibleBlocks} mais
                                </span>
                              ) : null}
                            </div>
                          )}
                        </button>
                      );
                    })}

                    {/* Aulas Posicionadas Exatamente pelo Horário */}
                    {daySchedule.classes.map((cls, classIndex) => {
                      const subject = subjectMap.get(cls.subjectId);
                      const location = cls.locationId
                        ? locationMap.get(cls.locationId)
                        : undefined;
                      const isPractice = cls.classType === "practice";
                      const isFortnightly = isFortnightlyClass(cls.frequency);
                      const isSelected = selectedClassId === cls.id;

                      const startMin = timeToMinutes(cls.startTime);
                      const endMin = timeToMinutes(cls.endTime);
                      const durationMinutes = Math.max(30, endMin - startMin);
                      const { topPx, heightPx } = placeOnAxis(cls.startTime, cls.endTime, 54);
                      const isCompact = durationMinutes <= 75;

                      const badgeHint =
                        cls.frequency === "week_a" || cls.frequency === "week_b"
                          ? "Quinzenal"
                          : cls.groupLabel !== "TODOS"
                            ? cls.groupLabel
                            : null;
                      const prof = cls.professorOverride || subject?.professor || "A definir";
                      const card = describeClassCard(cls, dayDateKey);
                      const showAction = card.action !== null && heightPx >= 120;
                      const { onMouseEnter, onMouseLeave, onFocus, onBlur, ...describedBy } =
                        getPreviewProps(cls, dayDateKey);

                      return (
                        <div
                          key={cls.id}
                          onMouseEnter={onMouseEnter}
                          onMouseLeave={onMouseLeave}
                          style={{
                            top: `${topPx}px`,
                            height: `${heightPx}px`,
                            ...enterDelay(daySchedule.freeWindows.length + classIndex),
                          }}
                          className={`grid-card-enter absolute left-1.5 right-1.5 rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex transition-[color,background-color,border-color,opacity,transform] duration-120 ease-out ${
                            card.isPast && !isSelected && card.action !== "attendance"
                              ? "opacity-60 hover:opacity-100"
                              : ""
                          } ${getClassCardClasses({ isPractice, isFortnightly, isSelected })}`}
                        >
                          {!isFortnightly ? (
                            <div
                              className={`w-[3px] shrink-0 ${isPractice ? "bg-practice" : "bg-theory"}`}
                              aria-hidden="true"
                            />
                          ) : null}

                          <div className="flex-1 min-w-0 flex flex-col">
                          <button
                            type="button"
                            onClick={() => onOpenClassDetail(cls, dayDateKey)}
                            onFocus={onFocus}
                            onBlur={onBlur}
                            {...describedBy}
                            className={`${
                              isCompact ? "p-1.5 gap-[2px]" : "p-2.5 gap-xs"
                            } flex-1 min-h-0 text-left flex flex-col justify-between min-w-0 overflow-hidden rounded-lg transition-transform duration-120 ease-out active:scale-[0.99] motion-reduce:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center justify-between gap-x-1 gap-y-0.5 flex-wrap">
                                <span
                                  className={`font-label tabular-nums shrink-0 whitespace-nowrap ${
                                    isCompact ? "text-[11px] leading-[14px]" : "text-label-sm"
                                  } ${isSelected ? "text-primary" : "text-on-surface-secondary"}`}
                                >
                                  {cls.startTime} – {cls.endTime}
                                </span>
                                {card.attendanceStatus ? (
                                  <AttendanceMark status={card.attendanceStatus} />
                                ) : null}
                                {badgeHint ? (
                                  isFortnightly ? (
                                    <span
                                      className={`shrink-0 inline-flex items-center px-1.5 py-[1px] rounded-sm font-label text-[10px] leading-[13px] uppercase ${getClassBadgeClasses(
                                        isPractice,
                                        true,
                                      )}`}
                                    >
                                      {badgeHint}
                                    </span>
                                  ) : (
                                    <span className="min-w-0 font-label text-[10px] leading-[13px] text-on-surface-secondary truncate">
                                      {badgeHint}
                                    </span>
                                  )
                                ) : null}
                              </div>

                              <h3
                                className={`font-title text-on-surface break-words ${
                                  isCompact
                                    ? "text-[13px] leading-[16px] truncate mt-0.5"
                                    : showAction && durationMinutes < 150
                                      ? "text-title-md truncate mt-xs"
                                      : "text-title-md line-clamp-2 mt-xs"
                                }`}
                              >
                                {subject?.name ?? "Disciplina"}
                              </h3>

                              {durationMinutes >= 120 && cls.groupLabel && (!showAction || durationMinutes >= 150) ? (
                                <span
                                  className={`inline-flex items-center mt-1 px-1.5 py-[1px] rounded font-label text-[10px] leading-[13px] uppercase ${
                                    isPractice
                                      ? "bg-practice-container text-on-practice-container"
                                      : "bg-theory-container text-theory"
                                  }`}
                                >
                                  {cls.groupLabel}
                                </span>
                              ) : null}
                            </div>

                            <div className="flex flex-col gap-[2px] min-w-0">
                              <div className="flex items-center gap-1 min-w-0">
                                {durationMinutes >= 120 ? (
                                  <MapPin
                                    className={`w-3 h-3 shrink-0 ${
                                      isPractice ? "text-on-practice-container" : "text-theory"
                                    }`}
                                    strokeWidth={1.75}
                                    aria-hidden="true"
                                  />
                                ) : null}
                                <span
                                  className={`font-label truncate ${
                                    isCompact ? "text-[11px] leading-[14px]" : "text-label-sm"
                                  } ${isPractice ? "text-on-practice-container" : "text-theory"}`}
                                >
                                  {location?.name ?? cls.roomOrObs}
                                </span>
                              </div>
                              {durationMinutes >= (showAction ? 210 : 180) ? (
                                <div className="flex items-center gap-1 min-w-0 text-on-surface-secondary">
                                  <User className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                                  <span className="font-label text-label-sm truncate">
                                    {prof}
                                  </span>
                                </div>
                              ) : null}
                            </div>
                          </button>
                          {showAction && card.action ? (
                            <div className="shrink-0 px-1.5 pb-1.5">
                              <ClassCardActionBar
                                action={card.action}
                                size="compact"
                                subjectName={subject?.name ?? "Disciplina"}
                                locationLink={card.locationLink}
                                onSetAttendance={(status) => onSetAttendance?.(cls, dayDateKey, status)}
                                onCreateFieldNote={() => onCreateFieldNote?.(cls)}
                              />
                            </div>
                          ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
          </div>
        </section>
        {panelOpen ? (
          <div className="sticky top-xl min-w-0">{pendingsPanel(true)}</div>
        ) : null}
        </div>

        {/* Resumo da semana: carga de aulas, tempo livre planejado e provas */}
        <section aria-label="Resumo semanal">
          <div className="bg-surface-card border border-outline rounded-lg px-page-margin py-md flex flex-wrap items-center justify-between gap-md">
            <dl className="flex flex-wrap items-center gap-x-lg gap-y-sm min-w-0">
              <div className="flex items-center gap-xs min-w-0">
                <Layers className="w-4 h-4 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <dt className="sr-only">Aulas</dt>
                <dd className="font-label text-label-md text-on-surface tabular-nums">
                  {formatMinutesBrief(weekLoad.classMinutes)} de aula
                  <span className="text-on-surface-secondary">
                    {" "}
                    · {summary.practicesCount} {summary.practicesCount === 1 ? "prática" : "práticas"} ·{" "}
                    {summary.theoriesCount} {summary.theoriesCount === 1 ? "teórica" : "teóricas"}
                  </span>
                </dd>
              </div>
              <div className="flex items-center gap-sm min-w-0">
                <CalendarPlus className="w-4 h-4 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <dt className="sr-only">Tempo livre planejado</dt>
                <dd className="flex items-center gap-sm font-label text-label-md text-on-surface tabular-nums">
                  {weekLoad.plannedMinutes > 0 ? (
                    <span>
                      {formatMinutesBrief(weekLoad.plannedMinutes)}
                      <span className="text-on-surface-secondary">
                        {" "}
                        de {formatMinutesBrief(weekLoad.freeMinutes)} livres planejadas
                      </span>
                    </span>
                  ) : (
                    <span>
                      {formatMinutesBrief(weekLoad.freeMinutes)} livres
                      <span className="text-on-surface-secondary"> · nada planejado ainda</span>
                    </span>
                  )}
                  <span
                    role="meter"
                    aria-label={`${weekLoad.plannedPercent}% do tempo livre planejado`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={weekLoad.plannedPercent}
                    className="hidden sm:block w-16 h-1 rounded-full bg-outline/70 overflow-hidden"
                  >
                    <span
                      className="block h-full rounded-full bg-primary"
                      style={{ width: `${weekLoad.plannedPercent}%` }}
                    />
                  </span>
                </dd>
              </div>
              <div className="flex items-center gap-xs min-w-0">
                <CalendarClock
                  className={`w-4 h-4 shrink-0 ${weekLoad.examsCount > 0 ? "text-warning" : "text-on-surface-muted"}`}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <dt className="sr-only">Provas</dt>
                <dd
                  className={`font-label text-label-md tabular-nums ${
                    weekLoad.examsCount > 0 ? "text-warning" : "text-on-surface-secondary"
                  }`}
                >
                  {weekLoad.examsCount === 0
                    ? "Sem provas"
                    : weekLoad.examsCount === 1
                      ? "1 prova"
                      : `${weekLoad.examsCount} provas`}
                </dd>
              </div>
            </dl>
            {classes.length > 0 && onShareSchedule ? (
              <button
                type="button"
                onClick={() => void onShareSchedule()}
                className="shrink-0 inline-flex items-center gap-xs px-sm py-xs min-h-[36px] rounded-md bg-surface-subtle border border-outline font-label text-label-sm text-primary hover:bg-primary-container transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Share2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Compartilhar grade</span>
              </button>
            ) : null}
          </div>
        </section>
          </>
        )}
          </>
        )}
      </main>
      {classPreview}
    </div>
  );
}
