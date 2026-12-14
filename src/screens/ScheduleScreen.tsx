import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { m } from "motion/react";
import { FoldVertical, ListTodo, Lock, Plus, Search } from "lucide-react";
import { useIsDesktop } from "../hooks/useMediaQuery";
import { useNow } from "../hooks/useNow";
import { useHorizontalSwipe } from "../hooks/useHorizontalSwipe";
import { useStoredToggle } from "../hooks/useStoredToggle";
import {
  formatShortPtDate,
  getIsoWeekday,
  getWeekdayName,
  timeToMinutes,
  toDateKey,
} from "../lib/dateUtils";
import {
  computeNowLineOffset,
  computeWeekOffsetForDate,
  formatWeekRangeLabel,
  groupExamsByDateKey,
  isSessionPast,
  resolveViewedWeek,
} from "../lib/weekGridEngine";
import { useAnyPanelOpen } from "../lib/openPanels";
import {
  buildMobileShiftTimeline,
  computeDesktopTimeGrid,
  computeWindowOccupancy,
  getBlocksForWindow,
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
import { getLocationMapsLink, resolveClassCardAction } from "../lib/classCardEngine";
import {
  computeSubjectAttendanceStats,
  describeAbsenceAllowance,
  getAttendanceForOccurrence,
} from "../lib/attendanceEngine";
import { useClassHoverPreview } from "../components/ClassCardParts";
import { EASE_CLINICAL } from "../lib/motion";
import { WeekNavigator } from "../components/grade/WeekNavigator";
import { ExamChip } from "../components/grade/ExamChip";
import { MobileDayPills } from "../components/grade/MobileDayPills";
import { MobileFreeWindowCard } from "../components/grade/MobileFreeWindowCard";
import { MobileClassCard } from "../components/grade/MobileClassCard";
import { DesktopWeekGrid } from "../components/grade/DesktopWeekGrid";
import { DesktopFreeWindow } from "../components/grade/DesktopFreeWindow";
import { DesktopClassCard } from "../components/grade/DesktopClassCard";
import { WeekLoadSummary } from "../components/grade/WeekLoadSummary";
import { SemesterSwitcher } from "../components/grade/SemesterSwitcher";
import { GradeEmptyState } from "../components/grade/GradeEmptyState";
import { FirstUseHint } from "../components/FirstUseHint";
import {
  COLLAPSED_HOUR_PX,
  DESKTOP_PIXELS_PER_HOUR,
  GRADE_DAYS as DAYS,
  type ClassCardState,
} from "../components/grade/gradeConstants";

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
  onOpenSearch?: () => void;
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

const DESKTOP_VIEW_TABS = [
  { id: "week", label: "Semana" },
  { id: "month", label: "Mês" },
] as const;

const MOBILE_VIEW_TABS = [
  { id: "week", label: "Semana" },
  { id: "month", label: "Mês" },
  { id: "pending", label: "Pendências" },
] as const;

const GRADE_CLASS_TAP_HINT =
  "Toque numa aula para marcar presença ou falta, ver o local e o checklist da prática.";

const PANEL_STORAGE_KEY = "medflow_grade_pending_panel_v1";
const COMPACT_STORAGE_KEY = "medflow_grade_compact_hours_v1";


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
  onOpenSearch,
}: ScheduleScreenProps) {
  const [semesterMenuOpen, setSemesterMenuOpen] = useState(false);
  const [selectedViewMode, setViewMode] = useState<"week" | "month" | "pending">("week");
  const [panelOpen, togglePanel] = useStoredToggle(PANEL_STORAGE_KEY, "hidden", "visible");
  const [compactHours, toggleCompactHours] = useStoredToggle(COMPACT_STORAGE_KEY, "off", "on");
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
  const weekHasClasses = ([1, 2, 3, 4, 5] as const).some((d) => desktopGrid.days[d].classes.length > 0);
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
  const placeOnAxis = (startTime: string, endTime: string, minHeight: number) => {
    const top = timeAxis.toPx(timeToMinutes(startTime));
    const bottom = timeAxis.toPx(timeToMinutes(endTime));
    return { topPx: top + 2, heightPx: Math.max(minHeight, bottom - top - 4) };
  };

  const weekDateKeys = viewedWeek.dateKeys;
  const examsByDate = groupExamsByDateKey(exams, weekDateKeys);
  const isTodayInView = weekDateKeys.includes(todayKey);
  const getWindowBlocks = (
    day: DayOfWeek,
    dateKey: string,
    slot: { startTime: string; endTime: string },
  ): FreeWindowBlock[] =>
    selectedSemester
      ? getBlocksForWindow(freeWindowBlocks, {
          semesterId: selectedSemester.id,
          dayOfWeek: day,
          weekParity: viewedWeekParity,
          dateKey,
          windowStart: slot.startTime,
          windowEnd: slot.endTime,
        })
      : [];
  const weekLoad = computeWeekLoad({
    classes: DAYS.flatMap((d) => desktopGrid.days[d].classes),
    windows: DAYS.flatMap((d, idx) =>
      desktopGrid.days[d].freeWindows.map((slot) => ({
        startTime: slot.startTime,
        endTime: slot.endTime,
        plannedMinutes: computeWindowOccupancy(
          slot.startTime,
          slot.endTime,
          getWindowBlocks(d, weekDateKeys[idx], slot),
        ).occupiedMinutes,
      })),
    ),
    examsCount: weekDateKeys.reduce((sum, key) => sum + (examsByDate.get(key)?.length ?? 0), 0),
  });
  const nowLineOffset =
    isTodayInView &&
    computeNowLineOffset(nowMinutes, desktopGrid.gridStartHour, desktopGrid.gridEndHour, 1) !== null
      ? timeAxis.toPx(nowMinutes)
      : null;
  const nowLabel = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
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

  const endReviewDrag = () => {
    setDraggingReviewId(null);
    setDropTargetKey(null);
  };

  // Class cards: contextual action, attendance and the desktop hover preview.
  const describeClassCard = (cls: ClassSession, dateKey: string): ClassCardState => {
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
        <SemesterSwitcher
          semesters={semesters}
          selectedSemester={selectedSemester}
          open={semesterMenuOpen}
          onToggle={() => setSemesterMenuOpen((o) => !o)}
          onClose={closeSemesterMenu}
          onSelect={onSelectSemester}
        />

        <div className="flex items-center gap-sm">
          {onOpenSearch ? (
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Buscar no MedFlow"
              className="inline-flex items-center justify-center w-10 h-10 bg-surface-card text-on-surface-secondary border border-outline rounded-md shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors duration-120 ease-out hover:bg-surface-subtle hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Search className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          ) : null}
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
          <GradeEmptyState onStartImport={onStartImport} onCreateSemester={onCreateSemester} />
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

          <MobileDayPills
            selectedDay={selectedDay}
            weekDateKeys={weekDateKeys}
            todayKey={todayKey}
            examsByDate={examsByDate}
            classesByDay={{
              1: desktopGrid.days[1].classes,
              2: desktopGrid.days[2].classes,
              3: desktopGrid.days[3].classes,
              4: desktopGrid.days[4].classes,
              5: desktopGrid.days[5].classes,
            }}
            onSelectDay={onSelectDay}
          />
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

          <FirstUseHint
            id="grade_class_tap"
            when={desktopGrid.days[selectedDay].classes.length > 0}
            caret="down"
          >
            {GRADE_CLASS_TAP_HINT}
          </FirstUseHint>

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
                  const mobileDateKey = getDateKeyForDay(selectedDay);
                  if (item.kind === "free") {
                    const slot = item.slot;
                    return (
                      <MobileFreeWindowCard
                        key={slot.id}
                        slot={slot}
                        dateKey={mobileDateKey}
                        plannedBlocks={getWindowBlocks(selectedDay, mobileDateKey, slot)}
                        isPast={isPast(mobileDateKey, slot.endTime)}
                        onPlan={() =>
                          onOpenWindowPlanner({
                            dayOfWeek: selectedDay,
                            dateKey: mobileDateKey,
                            weekParity: viewedWeekParity,
                            startTime: slot.startTime,
                            endTime: slot.endTime,
                            shiftLabel: slot.shiftLabel,
                          })
                        }
                      />
                    );
                  }

                  const cls = item.classSession;
                  const classDateKey = getDateKeyForDay(cls.dayOfWeek);
                  return (
                    <MobileClassCard
                      key={cls.id}
                      cls={cls}
                      subject={subjectMap.get(cls.subjectId)}
                      location={cls.locationId ? locationMap.get(cls.locationId) : undefined}
                      card={describeClassCard(cls, classDateKey)}
                      onOpen={() => onOpenClassDetail(cls, classDateKey)}
                      onSetAttendance={(status) => onSetAttendance?.(cls, classDateKey, status)}
                      onCreateFieldNote={() => onCreateFieldNote?.(cls)}
                    />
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
          <FirstUseHint id="grade_class_tap" when={weekHasClasses} caret="down" className="max-w-[36rem]">
            {GRADE_CLASS_TAP_HINT}
          </FirstUseHint>
          <DesktopWeekGrid
            weekKey={viewedWeek.mondayKey}
            weekDateKeys={weekDateKeys}
            todayKey={todayKey}
            parityShortLabel={parityShortLabel}
            parityLongLabel={parityLongLabel}
            examsByDate={examsByDate}
            getSubjectName={(subjectId) => subjectMap.get(subjectId)?.name}
            isReadOnly={isArchived}
            onOpenExam={handleOpenExam}
            timeAxis={timeAxis}
            nowLineOffset={nowLineOffset}
            nowLabel={nowLabel}
            nowLineRef={nowLineRef}
            renderColumn={(day, columnIndex, dayDateKey) => {
              const daySchedule = desktopGrid.days[day];
              const enterDelay = (itemIndex: number) =>
                ({ "--enter-delay": `${columnIndex * 30 + itemIndex * 25}ms` }) as CSSProperties;

              return (
                <>
                  {/* Janelas Livres da Coluna */}
                  {daySchedule.freeWindows.map((slot, slotIndex) => {
                    const { topPx, heightPx } = placeOnAxis(slot.startTime, slot.endTime, 44);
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
                      <DesktopFreeWindow
                        key={slot.id}
                        slot={slot}
                        dateKey={dayDateKey}
                        blocks={getWindowBlocks(day, dayDateKey, slot)}
                        topPx={topPx}
                        heightPx={heightPx}
                        axisToPx={timeAxis.toPx}
                        enterStyle={enterDelay(slotIndex)}
                        isPast={slotPast}
                        dropState={isDropTarget ? "target" : acceptsDrop ? "accepting" : "idle"}
                        onOpen={() => onOpenWindowPlanner(windowContext)}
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
                          acceptsDrop ? () => setDropTargetKey((k) => (k === dropKey ? null : k)) : undefined
                        }
                        onDrop={
                          acceptsDrop
                            ? (event) => {
                                event.preventDefault();
                                const reviewId = event.dataTransfer.getData(REVIEW_DRAG_TYPE) || draggingReviewId;
                                const review = reviewId ? reviewMap.get(reviewId) : undefined;
                                endReviewDrag();
                                if (review) void onScheduleReviewAtWindow?.(review, windowContext);
                              }
                            : undefined
                        }
                      />
                    );
                  })}

                  {/* Aulas Posicionadas Exatamente pelo Horário */}
                  {daySchedule.classes.map((cls, classIndex) => {
                    const { topPx, heightPx } = placeOnAxis(cls.startTime, cls.endTime, 54);
                    return (
                      <DesktopClassCard
                        key={cls.id}
                        cls={cls}
                        subject={subjectMap.get(cls.subjectId)}
                        location={cls.locationId ? locationMap.get(cls.locationId) : undefined}
                        card={describeClassCard(cls, dayDateKey)}
                        isSelected={selectedClassId === cls.id}
                        topPx={topPx}
                        heightPx={heightPx}
                        enterStyle={enterDelay(daySchedule.freeWindows.length + classIndex)}
                        previewProps={getPreviewProps(cls, dayDateKey)}
                        onOpen={() => onOpenClassDetail(cls, dayDateKey)}
                        onSetAttendance={(status) => onSetAttendance?.(cls, dayDateKey, status)}
                        onCreateFieldNote={() => onCreateFieldNote?.(cls)}
                      />
                    );
                  })}
                </>
              );
            }}
          />
        </section>
        {panelOpen ? (
          <div className="sticky top-xl min-w-0">{pendingsPanel(true)}</div>
        ) : null}
        </div>

        {/* Resumo da semana: carga de aulas, tempo livre planejado e provas */}
        <WeekLoadSummary
          load={weekLoad}
          practicesCount={summary.practicesCount}
          theoriesCount={summary.theoriesCount}
          onShare={classes.length > 0 && onShareSchedule ? () => void onShareSchedule() : undefined}
        />
          </>
        )}
          </>
        )}
      </main>
      {classPreview}
    </div>
  );
}
