import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  Dumbbell,
  GraduationCap,
  Minimize2,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { useRetainedValue } from "../hooks/useRetainedValue";
import type { FocusTimerController } from "../hooks/useFocusTimer";
import { formatFocusClock, type FocusPreset } from "../lib/focusTimerEngine";
import { AdaptivePanel } from "./AdaptivePanel";
import { formatShortPtDate, getWeekdayName, timeToMinutes, toDateKey } from "../lib/dateUtils";
import { formatErrorMessage } from "../lib/errorUtils";
import {
  computeWindowOccupancy,
  formatMinutesBrief,
  getBlocksForWindow,
  hasBlockOverlap,
  isBlockCompletedOnDate,
} from "../lib/freeWindowEngine";
import { sortUpcomingExams } from "../lib/studyEngine";
import type {
  Exam,
  FreeBlockCategory,
  FreeBlockRecurrence,
  FreeWindowBlock,
  FreeWindowContext,
  SpacedReview,
  StudyFormat,
  StudyTopic,
  Subject,
} from "../types/domain";

import { AnimatedCheck, SlidingPill } from "./MotionPrimitives";
import { AnimatePresence, m } from "motion/react";
import { FADE, FADE_EXIT, SPRING_SNAPPY } from "../lib/motion";
import { getReviewStage } from "../lib/reviewGuide";
interface FreeWindowPlannerSheetProps {
  windowContext: FreeWindowContext | null;
  semesterId: string;
  isReadOnly?: boolean;
  subjects: Subject[];
  exams: Exam[];
  reviews: SpacedReview[];
  topics: StudyTopic[];
  blocks: FreeWindowBlock[];
  onClose: () => void;
  onSaveBlock: (
    payload: Omit<FreeWindowBlock, "id" | "createdAt"> & { id?: string; createdAt?: string },
  ) => Promise<FreeWindowBlock>;
  onDeleteBlock: (blockId: string) => Promise<void>;
  onToggleBlockCompleted: (blockId: string, dateKey: string) => Promise<void>;
  focusTimer: FocusTimerController;
  onFinishFocus: () => Promise<{ reviewId?: string | null }>;
  onToggleReview: (reviewId: string) => void;
  onNotify?: (message: string, kind?: "success" | "error") => void;
}

const CATEGORIES: Array<{
  id: FreeBlockCategory;
  label: string;
  Icon: typeof BookOpen;
}> = [
  { id: "study", label: "Estudo", Icon: BookOpen },
  { id: "review", label: "Revisão", Icon: GraduationCap },
  { id: "workout", label: "Treino", Icon: Dumbbell },
  { id: "personal", label: "Pessoal", Icon: Coffee },
  { id: "custom", label: "Outro", Icon: SlidersHorizontal },
];

const STUDY_FORMATS: Array<{ id: StudyFormat; label: string }> = [
  { id: "theory", label: "Teoria" },
  { id: "questions", label: "Questões" },
  { id: "summary", label: "Resumo" },
  { id: "flashcards", label: "Flashcards" },
];

const STUDY_FORMAT_LABEL: Record<StudyFormat, string> = {
  theory: "Teoria",
  questions: "Questões",
  summary: "Resumo",
  flashcards: "Flashcards",
};

const WORKOUT_PRESETS = ["Musculação", "Cardio", "Mobilidade / Outro"] as const;
const PERSONAL_PRESETS = ["Almoço", "Descanso", "Compromisso", "Livre"] as const;

const RECURRENCE_OPTIONS: Array<{ id: FreeBlockRecurrence; label: string }> = [
  { id: "once", label: "Esta semana" },
  { id: "week_a", label: "Semana A" },
  { id: "week_b", label: "Semana B" },
  { id: "weekly", label: "Toda semana" },
];

const RECURRENCE_SHORT_LABEL: Record<FreeBlockRecurrence, string> = {
  once: "Pontual",
  week_a: "Sem A",
  week_b: "Sem B",
  weekly: "Semanal",
};

export function FreeBlockCategoryIcon({
  category,
  className = "w-3.5 h-3.5 shrink-0",
}: {
  category: FreeBlockCategory;
  className?: string;
}) {
  switch (category) {
    case "study":
      return <BookOpen className={className} strokeWidth={1.75} aria-hidden="true" />;
    case "review":
      return <GraduationCap className={className} strokeWidth={1.75} aria-hidden="true" />;
    case "workout":
      return <Dumbbell className={className} strokeWidth={1.75} aria-hidden="true" />;
    case "personal":
      return <Coffee className={className} strokeWidth={1.75} aria-hidden="true" />;
    case "custom":
      return <SlidersHorizontal className={className} strokeWidth={1.75} aria-hidden="true" />;
  }
}

export function FreeWindowPlannerSheet({
  windowContext: windowContextProp,
  semesterId,
  isReadOnly = false,
  subjects,
  exams,
  reviews,
  topics,
  blocks,
  onClose,
  onSaveBlock,
  onDeleteBlock,
  onToggleBlockCompleted,
  focusTimer,
  onFinishFocus,
  onToggleReview,
  onNotify,
}: FreeWindowPlannerSheetProps) {
  const open = Boolean(windowContextProp);
  // Keep the last window while the exit animation runs.
  const windowContext = useRetainedValue(windowContextProp);
  const todayKey = toDateKey(new Date());

  const [mode, setMode] = useState<"plan" | "focus">("plan");
  const [formOpen, setFormOpen] = useState(false);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);

  // Planner form state
  const [category, setCategory] = useState<FreeBlockCategory>("study");
  const [subjectId, setSubjectId] = useState<string>("");
  const [studyFormat, setStudyFormat] = useState<StudyFormat>("questions");
  const [notes, setNotes] = useState("");
  const [examId, setExamId] = useState<string | null>(null);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [subtypeLabel, setSubtypeLabel] = useState<string>("Musculação");
  const [customTitle, setCustomTitle] = useState("");
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("09:30");
  const [recurrence, setRecurrence] = useState<FreeBlockRecurrence>("once");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Focus mode state (delegated to global focusTimer controller)
  const [reviewCtaId, setReviewCtaId] = useState<string | null>(null);
  const [finishingFocus, setFinishingFocus] = useState(false);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const topicMap = useMemo(() => new Map(topics.map((t) => [t.id, t])), [topics]);
  const reviewMap = useMemo(() => new Map(reviews.map((r) => [r.id, r])), [reviews]);

  const upcomingExams = useMemo(
    () => sortUpcomingExams(exams, todayKey).slice(0, 5),
    [exams, todayKey],
  );
  const pendingReviews = useMemo(
    () =>
      reviews
        .filter((r) => r.completedAt === null)
        .slice()
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 6),
    [reviews],
  );

  const windowBlocks = useMemo(() => {
    if (!windowContext || !semesterId) return [];
    return getBlocksForWindow(blocks, {
      semesterId,
      dayOfWeek: windowContext.dayOfWeek,
      weekParity: windowContext.weekParity,
      dateKey: windowContext.dateKey,
      windowStart: windowContext.startTime,
      windowEnd: windowContext.endTime,
    });
  }, [blocks, semesterId, windowContext]);

  const occupancy = useMemo(() => {
    if (!windowContext) {
      return {
        totalMinutes: 0,
        occupiedMinutes: 0,
        freeMinutes: 0,
        percentOccupied: 0,
        nextAvailableRange: null,
      };
    }
    return computeWindowOccupancy(windowContext.startTime, windowContext.endTime, windowBlocks);
  }, [windowContext, windowBlocks]);

  const focusableBlocks = useMemo(
    () => windowBlocks.filter((b) => b.category === "study" || b.category === "review"),
    [windowBlocks],
  );

  // Reset planner form state whenever opened with a new window context; keep active focus timer intact.
  useEffect(() => {
    if (!open || !windowContext) return;

    const currentBlocks = getBlocksForWindow(blocks, {
      semesterId,
      dayOfWeek: windowContext.dayOfWeek,
      weekParity: windowContext.weekParity,
      dateKey: windowContext.dateKey,
      windowStart: windowContext.startTime,
      windowEnd: windowContext.endTime,
    });
    const occ = computeWindowOccupancy(
      windowContext.startTime,
      windowContext.endTime,
      currentBlocks,
    );

    const isWeekendFocusOnly = windowContext.shiftLabel === "FIM DE SEMANA";
    setMode(
      isReadOnly ? "plan" : isWeekendFocusOnly ? "focus" : (windowContext.initialMode ?? "plan"),
    );
    setFormOpen(
      !isReadOnly &&
        !isWeekendFocusOnly &&
        currentBlocks.length === 0 &&
        windowContext.initialMode !== "focus",
    );
    setEditingBlockId(null);
    setFormError(null);
    setCategory("study");
    setSubjectId(subjects[0]?.id ?? "");
    setStudyFormat("questions");
    setNotes("");
    setExamId(null);
    setReviewId(null);
    setSubtypeLabel("Musculação");
    setCustomTitle("");
    setStartTime(occ.nextAvailableRange?.startTime ?? windowContext.startTime);
    setEndTime(occ.nextAvailableRange?.endTime ?? windowContext.endTime);
    setRecurrence("once");

    setReviewCtaId(null);
    setFinishingFocus(false);
    if (!focusTimer.snapshot.hasSession) {
      const firstId =
        windowContext.initialBlockId ??
        currentBlocks.find((b) => b.category === "study" || b.category === "review")?.id ??
        null;
      const firstBlock = firstId ? currentBlocks.find((b) => b.id === firstId) : undefined;
      focusTimer.attachContext({
        blockId: firstBlock?.id ?? null,
        blockTitle: firstBlock?.title ?? null,
        semesterId,
        dateKey: windowContext.dateKey,
        windowContext,
      });
    }
  }, [open, isReadOnly, windowContext?.dayOfWeek, windowContext?.startTime, windowContext?.endTime, windowContext?.dateKey, windowContext?.shiftLabel, windowContext?.initialMode, windowContext?.initialBlockId]);

  if (!windowContext) return null;

  const handleSelectCategory = (nextCat: FreeBlockCategory): void => {
    setCategory(nextCat);
    setFormError(null);
    if (nextCat === "workout") {
      setSubtypeLabel("Musculação");
    } else if (nextCat === "personal") {
      setSubtypeLabel("Descanso");
    } else if (nextCat === "study") {
      if (!subjectId && subjects[0]) setSubjectId(subjects[0].id);
    } else if (nextCat === "review") {
      if (!examId && !reviewId) {
        if (pendingReviews[0]) {
          const rev = pendingReviews[0];
          const t = topicMap.get(rev.topicId);
          setReviewId(rev.id);
          setExamId(null);
          setSubjectId(t?.subjectId ?? "");
          setCustomTitle(t ? `Revisão: ${t.title}` : "Revisão espaçada");
        } else if (upcomingExams[0]) {
          const ex = upcomingExams[0];
          setExamId(ex.id);
          setReviewId(null);
          setSubjectId(ex.subjectId);
          setCustomTitle(`Revisão p/ ${ex.title}`);
        }
      }
    }
  };

  const resetFormToNew = (openAfter = true): void => {
    setEditingBlockId(null);
    setFormError(null);
    setCategory("study");
    setSubjectId(subjects[0]?.id ?? "");
    setStudyFormat("questions");
    setNotes("");
    setExamId(null);
    setReviewId(null);
    setSubtypeLabel("Musculação");
    setCustomTitle("");
    setStartTime(occupancy.nextAvailableRange?.startTime ?? windowContext.startTime);
    setEndTime(occupancy.nextAvailableRange?.endTime ?? windowContext.endTime);
    setRecurrence("once");
    setFormOpen(openAfter);
  };

  const startEditingBlock = (block: FreeWindowBlock): void => {
    setEditingBlockId(block.id);
    setFormError(null);
    setCategory(block.category);
    setSubjectId(block.subjectId ?? subjects[0]?.id ?? "");
    setStudyFormat(block.studyFormat ?? "questions");
    setNotes(block.notes);
    setExamId(block.examId);
    setReviewId(block.reviewId);
    setSubtypeLabel(block.subtypeLabel || (block.category === "workout" ? "Musculação" : "Descanso"));
    setCustomTitle(block.title);
    setStartTime(block.startTime);
    setEndTime(block.endTime);
    setRecurrence(block.recurrence);
    setFormOpen(true);
  };

  const deriveTitle = (): string => {
    if (category === "study") {
      const subName = subjectMap.get(subjectId)?.name;
      const fmtLabel = STUDY_FORMAT_LABEL[studyFormat];
      if (notes.trim().length > 0 && subName) {
        return `${fmtLabel} · ${subName} (${notes.trim()})`;
      }
      if (subName) return `${fmtLabel} · ${subName}`;
      return customTitle.trim() || `${fmtLabel} de Estudo`;
    }
    if (category === "review") {
      return customTitle.trim() || "Revisão para Prova";
    }
    if (category === "workout" || category === "personal") {
      return customTitle.trim() || subtypeLabel;
    }
    return customTitle.trim();
  };

  const handleSave = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (isReadOnly || !semesterId) return;

    setFormError(null);
    const title = deriveTitle();
    if (title.length < 2) {
      setFormError("Informe um título ou selecione uma atividade.");
      return;
    }

    const winStartMin = timeToMinutes(windowContext.startTime);
    const winEndMin = timeToMinutes(windowContext.endTime);
    const candStartMin = timeToMinutes(startTime);
    const candEndMin = timeToMinutes(endTime);

    if (candEndMin <= candStartMin) {
      setFormError("O horário final deve ser maior que o horário inicial.");
      return;
    }
    if (candStartMin < winStartMin || candEndMin > winEndMin) {
      setFormError(
        `O horário precisa estar dentro da janela (${windowContext.startTime} – ${windowContext.endTime}).`,
      );
      return;
    }

    if (hasBlockOverlap(startTime, endTime, windowBlocks, editingBlockId ?? undefined)) {
      setFormError("Esse horário sobrepõe outra atividade já planejada nesta janela.");
      return;
    }

    const existingBlock = editingBlockId
      ? windowBlocks.find((b) => b.id === editingBlockId)
      : undefined;

    setSaving(true);
    try {
      const saved = await onSaveBlock({
        id: editingBlockId ?? undefined,
        createdAt: existingBlock?.createdAt,
        semesterId,
        dayOfWeek: windowContext.dayOfWeek,
        startTime,
        endTime,
        category,
        title,
        recurrence,
        dateKey: recurrence === "once" ? windowContext.dateKey : null,
        subjectId:
          category === "study" || category === "review"
            ? subjectId || null
            : null,
        studyFormat:
          category === "study"
            ? studyFormat
            : category === "review"
              ? (existingBlock?.studyFormat ?? null)
              : null,
        examId: category === "review" ? examId : null,
        reviewId: category === "review" ? reviewId : null,
        subtypeLabel:
          category === "workout" || category === "personal" ? subtypeLabel : "",
        notes: notes.trim(),
        completedDates: existingBlock?.completedDates ?? [],
        loggedMinutes: existingBlock?.loggedMinutes ?? 0,
      });

      onNotify?.(
        editingBlockId ? "Atividade da janela atualizada." : "Atividade adicionada à janela livre.",
      );
      if (saved.category === "study" || saved.category === "review") {
        if (!focusTimer.snapshot.hasSession) {
          focusTimer.attachContext({
            blockId: saved.id,
            blockTitle: saved.title,
            semesterId,
            dateKey: windowContext.dateKey,
            windowContext,
          });
        }
      }
      resetFormToNew(false);
    } catch (err) {
      setFormError(formatErrorMessage(err, "Erro ao salvar atividade."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (blockId: string): Promise<void> => {
    if (isReadOnly) return;
    setDeletingId(blockId);
    try {
      await onDeleteBlock(blockId);
      if (focusTimer.state.blockId === blockId) {
        focusTimer.setBlock(null, null);
      }
      if (editingBlockId === blockId) {
        resetFormToNew(false);
      }
    } catch (err) {
      onNotify?.(formatErrorMessage(err, "Erro ao excluir atividade."), "error");
    } finally {
      setDeletingId(null);
    }
  };

  const handleSelectFocusPreset = (preset: FocusPreset): void => {
    focusTimer.selectPreset(preset);
    setReviewCtaId(null);
  };

  const handleStartFocusForBlock = (block: FreeWindowBlock): void => {
    if (isReadOnly) return;
    if (!focusTimer.snapshot.hasSession) {
      focusTimer.reset();
      focusTimer.attachContext({
        blockId: block.id,
        blockTitle: block.title,
        semesterId,
        dateKey: windowContext.dateKey,
        windowContext,
      });
    } else if (!focusTimer.state.blockId) {
      focusTimer.attachContext({
        blockId: block.id,
        blockTitle: block.title,
        semesterId,
        dateKey: windowContext.dateKey,
        windowContext,
      });
    }
    setMode("focus");
    setReviewCtaId(null);
  };

  const handleFinishFocusSession = async (): Promise<void> => {
    if (isReadOnly || finishingFocus) return;
    setFinishingFocus(true);
    try {
      const result = await onFinishFocus();
      if (result.reviewId) {
        const rev = reviewMap.get(result.reviewId);
        if (rev && rev.completedAt === null) {
          setReviewCtaId(rev.id);
        }
      }
    } catch (err) {
      onNotify?.(formatErrorMessage(err, "Erro ao registrar tempo focado."), "error");
    } finally {
      setFinishingFocus(false);
    }
  };

  const { state: focusState, snapshot: focusSnapshot } = focusTimer;
  const focusPreset = focusState.preset;
  const elapsedSeconds = focusSnapshot.elapsedSeconds;
  const running = focusSnapshot.isRunning;
  const linkedFocusBlockId = focusState.blockId ?? "";
  const clockText = formatFocusClock(focusSnapshot.displaySeconds);
  const [mins, secs] = clockText.split(":") as [string, string];
  const linkedBlock = blocks.find((b) => b.id === linkedFocusBlockId);
  const canStartTimer = focusPreset === "free" || focusSnapshot.displaySeconds > 0;

  return (
    <AdaptivePanel
      open={open}
      onClose={onClose}
      labelledBy="planner-drawer-title"
      drawerWidthClass="lg:w-[420px]"
    >
      {/* Header fixo */}
      <div className="flex items-start justify-between gap-md pt-xs shrink-0">
        <div className="flex flex-col gap-0.5 min-w-0">
          <h2 id="planner-drawer-title" className="font-headline text-headline-lg text-on-surface">
            Planejar Janela Livre
          </h2>
          <p className="font-label text-label-md text-on-surface-secondary tabular-nums">
            {getWeekdayName(windowContext.dayOfWeek)} ({windowContext.shiftLabel}) •{" "}
            {windowContext.startTime} – {windowContext.endTime} •{" "}
            {formatMinutesBrief(occupancy.totalMinutes)} disponíveis
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar planejador de janela"
          className="inline-flex items-center justify-center w-10 h-10 -mr-1.5 shrink-0 rounded-md text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <X className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {/* Mini Barra de Ocupação + Segmented Control */}
      <div className="flex flex-col gap-sm shrink-0">
        <div className="bg-surface-subtle border border-outline rounded-md p-sm flex flex-col gap-xs">
          <div className="flex items-center justify-between gap-sm font-label text-label-sm tabular-nums">
            <span className="text-on-surface">
              {occupancy.occupiedMinutes > 0
                ? `${formatMinutesBrief(occupancy.occupiedMinutes)} planejado`
                : "Janela totalmente livre"}
            </span>
            <span className="text-on-surface-secondary">
              {occupancy.freeMinutes > 0
                ? `${formatMinutesBrief(occupancy.freeMinutes)} livres`
                : "Turno preenchido"}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-outline overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-200 ease-out"
              style={{ width: `${occupancy.percentOccupied}%` }}
            />
          </div>
        </div>

        {!isReadOnly && windowContext.shiftLabel !== "FIM DE SEMANA" ? (
          <div
            role="tablist"
            aria-label="Modo da janela livre"
            className="grid grid-cols-2 p-xs bg-surface-subtle border border-outline rounded-md gap-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "plan"}
              onClick={() => setMode("plan")}
              className={`relative isolate py-1.5 px-md min-h-[38px] rounded-sm font-label text-body-medium transition-colors duration-120 ease-out ${
                mode === "plan"
                  ? "text-on-surface"
                  : "text-on-surface-secondary hover:text-on-surface"
              }`}
            >
              {mode === "plan" ? (
                <SlidingPill layoutId="free-window-planner-seg-1" className="inset-0 -z-10 rounded-sm bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]" />
              ) : null}
              Planejar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "focus"}
              onClick={() => setMode("focus")}
              className={`relative isolate py-1.5 px-md min-h-[38px] rounded-sm font-label text-body-medium transition-colors duration-120 ease-out ${
                mode === "focus"
                  ? "text-on-surface"
                  : "text-on-surface-secondary hover:text-on-surface"
              }`}
            >
              {mode === "focus" ? (
                <SlidingPill layoutId="free-window-planner-seg-1" className="inset-0 -z-10 rounded-sm bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]" />
              ) : null}
              Modo Foco
            </button>
          </div>
        ) : null}
      </div>

      {/* Área rolável */}
      <div className="flex-1 overflow-y-auto pr-0.5 flex flex-col gap-md">
        {mode === "plan" ? (
          <>
            {/* Lista de Sub-blocos Agendados */}
            {windowBlocks.length > 0 ? (
              <section aria-label="Atividades planejadas nesta janela" className="flex flex-col gap-xs">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-sm text-on-surface-secondary uppercase tracking-wider">
                    Blocos do turno ({windowBlocks.length})
                  </span>
                  {!isReadOnly && !formOpen && occupancy.nextAvailableRange ? (
                    <button
                      type="button"
                      onClick={() => resetFormToNew(true)}
                      className="inline-flex items-center gap-xs font-label text-label-sm text-primary hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Adicionar atividade</span>
                    </button>
                  ) : null}
                </div>

                <ul className="flex flex-col gap-xs">
                  <AnimatePresence initial={false}>
                  {windowBlocks.map((block) => {
                    const isDone = isBlockCompletedOnDate(block, windowContext.dateKey);
                    const linkedReview = block.reviewId ? reviewMap.get(block.reviewId) : undefined;
                    const showReviewCta =
                      isDone && linkedReview && linkedReview.completedAt === null;

                    return (
                      <m.li
                        key={block.id}
                        layout="position"
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.98, transition: FADE_EXIT }}
                        transition={FADE}
                        className="bg-surface border border-outline rounded-lg p-sm flex flex-col gap-xs"
                      >
                        <div className="flex items-start gap-sm">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isDone}
                            disabled={isReadOnly}
                            aria-label={`Concluir ${block.title}`}
                            onClick={() => {
                              if (!isReadOnly) {
                                void onToggleBlockCompleted(block.id, windowContext.dateKey);
                              }
                            }}
                            className="w-9 h-9 -m-1.5 flex items-center justify-center shrink-0 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          >
                            <span
                              className={`w-4 h-4 rounded-sm flex items-center justify-center transition-colors duration-120 ease-out ${
                                isDone
                                  ? "bg-primary border border-primary"
                                  : "bg-surface-card border border-outline-dashed"
                              }`}
                            >
                              <AnimatedCheck checked={isDone} className="w-3 h-3 text-on-primary" strokeWidth={1.75} />
                            </span>
                          </button>

                          <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                            <div className="flex items-center gap-xs flex-wrap">
                              <span className="inline-flex items-center gap-1 font-label text-label-sm text-on-surface-secondary tabular-nums">
                                <FreeBlockCategoryIcon
                                  category={block.category}
                                  className="w-3 h-3 text-primary shrink-0"
                                />
                                {block.startTime} – {block.endTime}
                              </span>
                              <span className="px-1.5 py-[1px] rounded bg-surface-subtle border border-outline font-label text-label-sm text-on-surface-secondary">
                                {RECURRENCE_SHORT_LABEL[block.recurrence]}
                              </span>
                              {block.loggedMinutes > 0 ? (
                                <span className="inline-flex items-center gap-0.5 font-label text-label-sm text-primary tabular-nums">
                                  <Clock className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                                  {block.loggedMinutes}min
                                </span>
                              ) : null}
                            </div>

                            <p
                              className={`font-body text-body-medium break-words ${
                                isDone
                                  ? "line-through text-on-surface-secondary"
                                  : "text-on-surface"
                              }`}
                            >
                              {block.title}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {!isReadOnly && (block.category === "study" || block.category === "review") ? (
                              <button
                                type="button"
                                onClick={() => handleStartFocusForBlock(block)}
                                aria-label={`Iniciar foco em ${block.title}`}
                                className="inline-flex items-center gap-1 px-2 py-1 min-h-[32px] rounded-md bg-primary-container text-primary font-label text-label-sm hover:opacity-90"
                              >
                                <Play className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                                <span>Foco</span>
                              </button>
                            ) : null}
                            {!isReadOnly ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => startEditingBlock(block)}
                                  aria-label={`Editar ${block.title}`}
                                  className="inline-flex items-center justify-center w-8 h-8 rounded-md text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface"
                                >
                                  <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingId === block.id}
                                  onClick={() => void handleDelete(block.id)}
                                  aria-label={`Excluir ${block.title}`}
                                  className="inline-flex items-center justify-center w-8 h-8 rounded-md text-on-surface-secondary hover:bg-error-container hover:text-error disabled:opacity-45"
                                >
                                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                                </button>
                              </>
                            ) : null}
                          </div>
                        </div>

                        {showReviewCta && !isReadOnly ? (
                          <div className="pl-7 pt-xs border-t border-outline flex items-center justify-between gap-sm">
                            <span className="font-label text-label-sm text-warning">
                              Revisão espaçada ainda pendente
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                onToggleReview(linkedReview.id);
                                onNotify?.("Revisão espaçada marcada como concluída.");
                              }}
                              className="inline-flex items-center gap-1 font-label text-label-sm text-primary hover:underline shrink-0"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                              <span>Marcar revisão como feita</span>
                            </button>
                          </div>
                        ) : null}
                      </m.li>
                    );
                  })}
                  </AnimatePresence>
                </ul>
              </section>
            ) : null}

            {/* Botão para abrir form quando fechado e houver espaço */}
            {!isReadOnly && !formOpen && windowBlocks.length > 0 ? (
              occupancy.nextAvailableRange ? (
                <button
                  type="button"
                  onClick={() => resetFormToNew(true)}
                  className="w-full inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-surface border border-dashed border-outline-dashed rounded-lg font-label text-body-medium text-primary hover:bg-surface-subtle"
                >
                  <Plus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Dividir turno (+ outra atividade)</span>
                </button>
              ) : (
                <p className="font-label text-label-sm text-on-surface-secondary text-center py-xs">
                  Todo o intervalo desta janela já está preenchido. Edite ou remova um bloco para reajustar.
                </p>
              )
            ) : null}

            {/* Formulário de Nova / Editar Atividade */}
            <AnimatePresence initial={false}>
            {!isReadOnly && formOpen ? (
              <m.form
                key="block-form"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: FADE_EXIT }}
                transition={FADE}
                onSubmit={(e) => void handleSave(e)}
                className="bg-surface border border-outline rounded-lg p-md flex flex-col gap-md"
              >
                <div className="flex items-center justify-between gap-sm">
                  <span className="font-title text-title-md text-on-surface">
                    {editingBlockId ? "Editar atividade" : "Nova atividade"}
                  </span>
                  {windowBlocks.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => resetFormToNew(false)}
                      className="font-label text-label-sm text-on-surface-secondary hover:text-on-surface"
                    >
                      Cancelar
                    </button>
                  ) : null}
                </div>

                {/* Seletor em Grid Compacto das 5 Categorias */}
                <div className="flex flex-col gap-xs">
                  <span className="font-label text-label-sm text-on-surface-secondary uppercase tracking-wider">
                    Categoria
                  </span>
                  <div className="grid grid-cols-5 gap-1.5">
                    {CATEGORIES.map(({ id, label, Icon }) => {
                      const active = category === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => handleSelectCategory(id)}
                          className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-md border font-label text-[11px] leading-tight transition-colors duration-120 ease-out ${
                            active
                              ? "bg-primary-container border-primary text-primary"
                              : "bg-surface-card border-outline text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface"
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span className="truncate max-w-full">{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Campos Específicos da Categoria */}
                {category === "study" ? (
                  <div className="flex flex-col gap-sm">
                    <div className="flex flex-col gap-xs">
                      <label htmlFor="fw-study-subject" className="font-label text-label-sm text-on-surface-secondary">
                        Disciplina
                      </label>
                      <select
                        id="fw-study-subject"
                        value={subjectId}
                        onChange={(e) => setSubjectId(e.target.value)}
                        className="w-full min-h-[40px] px-sm py-xs bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface"
                      >
                        <option value="">Estudo geral (sem disciplina)</option>
                        {subjects.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {sub.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col gap-xs">
                      <span className="font-label text-label-sm text-on-surface-secondary">
                        Formato
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {STUDY_FORMATS.map((fmt) => {
                          const selected = studyFormat === fmt.id;
                          return (
                            <button
                              key={fmt.id}
                              type="button"
                              onClick={() => setStudyFormat(fmt.id)}
                              className={`px-sm py-1.5 min-h-[34px] rounded-full border font-label text-label-sm transition-colors duration-120 ease-out ${
                                selected
                                  ? "bg-primary text-on-primary border-primary"
                                  : "bg-surface-card border-outline text-on-surface-secondary hover:text-on-surface"
                              }`}
                            >
                              {fmt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-col gap-xs">
                      <label htmlFor="fw-study-topic" className="font-label text-label-sm text-on-surface-secondary">
                        Tópico / assunto (opcional)
                      </label>
                      <input
                        id="fw-study-topic"
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Ex.: Abdome agudo obstrutivo"
                        className="w-full min-h-[40px] px-sm py-xs bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface"
                      />
                    </div>
                  </div>
                ) : null}

                {category === "review" ? (
                  <div className="flex flex-col gap-sm">
                    {upcomingExams.length > 0 ? (
                      <div className="flex flex-col gap-xs">
                        <span className="font-label text-label-sm text-on-surface-secondary">
                          Próximas provas (1 clique)
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {upcomingExams.map((ex) => {
                            const selected = examId === ex.id;
                            const subName = subjectMap.get(ex.subjectId)?.name ?? "";
                            return (
                              <button
                                key={ex.id}
                                type="button"
                                onClick={() => {
                                  setExamId(ex.id);
                                  setReviewId(null);
                                  setSubjectId(ex.subjectId);
                                  setCustomTitle(
                                    subName ? `Revisão ${ex.title} · ${subName}` : `Revisão ${ex.title}`,
                                  );
                                }}
                                className={`px-sm py-1.5 rounded-md border text-left font-label text-label-sm tabular-nums ${
                                  selected
                                    ? "bg-primary-container border-primary text-primary"
                                    : "bg-surface-card border-outline text-on-surface-secondary hover:text-on-surface"
                                }`}
                              >
                                {ex.title} ({formatShortPtDate(ex.examDate)})
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    {pendingReviews.length > 0 ? (
                      <div className="flex flex-col gap-xs">
                        <span className="font-label text-label-sm text-on-surface-secondary">
                          Revisões espaçadas pendentes
                        </span>
                        <div className="flex flex-col gap-1">
                          {pendingReviews.map((rev) => {
                            const t = topicMap.get(rev.topicId);
                            const subName = t ? subjectMap.get(t.subjectId)?.name : "";
                            const selected = reviewId === rev.id;
                            return (
                              <button
                                key={rev.id}
                                type="button"
                                onClick={() => {
                                  setReviewId(rev.id);
                                  setExamId(null);
                                  setSubjectId(t?.subjectId ?? "");
                                  setCustomTitle(t ? `Revisão: ${t.title}` : "Revisão espaçada");
                                }}
                                className={`w-full px-sm py-1.5 rounded-md border text-left flex items-center justify-between gap-sm font-label text-label-sm tabular-nums ${
                                  selected
                                    ? "bg-warning-container border-warning text-on-surface"
                                    : "bg-surface-card border-outline text-on-surface-secondary hover:text-on-surface"
                                }`}
                              >
                                <span className="truncate">
                                  {t?.title ?? "Tema"} {subName ? `· ${subName}` : ""}
                                </span>
                                <span className="shrink-0 text-warning">{getReviewStage(rev.intervalDays).step}ª rev.</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    <div className="flex flex-col gap-xs">
                      <label htmlFor="fw-review-title" className="font-label text-label-sm text-on-surface-secondary">
                        Título da revisão
                      </label>
                      <input
                        id="fw-review-title"
                        type="text"
                        value={customTitle}
                        onChange={(e) => setCustomTitle(e.target.value)}
                        placeholder="Ex.: Revisão P1 Cirurgia"
                        className="w-full min-h-[40px] px-sm py-xs bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface"
                      />
                    </div>
                  </div>
                ) : null}

                {category === "workout" ? (
                  <div className="flex flex-col gap-sm">
                    <div className="flex flex-wrap gap-1.5">
                      {WORKOUT_PRESETS.map((preset) => {
                        const selected = subtypeLabel === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              setSubtypeLabel(preset);
                              setCustomTitle("");
                            }}
                            className={`px-sm py-1.5 min-h-[34px] rounded-full border font-label text-label-sm ${
                              selected
                                ? "bg-primary text-on-primary border-primary"
                                : "bg-surface-card border-outline text-on-surface-secondary hover:text-on-surface"
                            }`}
                          >
                            {preset}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="text"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder={`Opcional: detalhar (${subtypeLabel})`}
                      aria-label="Título opcional do treino"
                      className="w-full min-h-[40px] px-sm py-xs bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface"
                    />
                  </div>
                ) : null}

                {category === "personal" ? (
                  <div className="flex flex-col gap-sm">
                    <div className="flex flex-wrap gap-1.5">
                      {PERSONAL_PRESETS.map((preset) => {
                        const selected = subtypeLabel === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              setSubtypeLabel(preset);
                              setCustomTitle("");
                            }}
                            className={`px-sm py-1.5 min-h-[34px] rounded-full border font-label text-label-sm ${
                              selected
                                ? "bg-primary text-on-primary border-primary"
                                : "bg-surface-card border-outline text-on-surface-secondary hover:text-on-surface"
                            }`}
                          >
                            {preset}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="text"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder={`Opcional: detalhar (${subtypeLabel})`}
                      aria-label="Título opcional pessoal"
                      className="w-full min-h-[40px] px-sm py-xs bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface"
                    />
                  </div>
                ) : null}

                {category === "custom" ? (
                  <div className="flex flex-col gap-xs">
                    <label htmlFor="fw-custom-title" className="font-label text-label-sm text-on-surface-secondary">
                      Título da atividade
                    </label>
                    <input
                      id="fw-custom-title"
                      type="text"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder="Ex.: Liga Acadêmica / Iniciação Científica"
                      className="w-full min-h-[40px] px-sm py-xs bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface"
                    />
                  </div>
                ) : null}

                {/* Horários Início / Fim */}
                <div className="grid grid-cols-2 gap-sm">
                  <div className="flex flex-col gap-xs">
                    <label htmlFor="fw-start-time" className="font-label text-label-sm text-on-surface-secondary">
                      Início
                    </label>
                    <input
                      id="fw-start-time"
                      type="time"
                      value={startTime}
                      min={windowContext.startTime}
                      max={windowContext.endTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full min-h-[40px] px-sm py-xs bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface tabular-nums"
                    />
                  </div>
                  <div className="flex flex-col gap-xs">
                    <label htmlFor="fw-end-time" className="font-label text-label-sm text-on-surface-secondary">
                      Término
                    </label>
                    <input
                      id="fw-end-time"
                      type="time"
                      value={endTime}
                      min={windowContext.startTime}
                      max={windowContext.endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full min-h-[40px] px-sm py-xs bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface tabular-nums"
                    />
                  </div>
                </div>

                {/* Recorrência em Pílulas Discretas */}
                <div className="flex flex-col gap-xs">
                  <span className="font-label text-label-sm text-on-surface-secondary">
                    Recorrência
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {RECURRENCE_OPTIONS.map((opt) => {
                      const selected = recurrence === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setRecurrence(opt.id)}
                          className={`px-sm py-1.5 min-h-[34px] rounded-md border font-label text-label-sm ${
                            selected
                              ? "bg-primary-container border-primary text-primary"
                              : "bg-surface-card border-outline text-on-surface-secondary hover:text-on-surface"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {formError ? (
                  <p role="alert" className="font-label text-label-sm text-error">
                    {formError}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full inline-flex items-center justify-center gap-xs px-md py-sm min-h-[42px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
                >
                  <Check className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    {saving
                      ? "Salvando..."
                      : editingBlockId
                        ? "Salvar alterações"
                        : "Adicionar à janela"}
                  </span>
                </button>
              </m.form>
            ) : null}
            </AnimatePresence>
          </>
        ) : (
          /* Aba Modo Foco */
          <div className="flex flex-col items-center gap-lg py-sm">
            {/* Seleção de atividade vinculada */}
            <div className="w-full flex flex-col gap-xs">
              <label htmlFor="fw-focus-block" className="font-label text-label-sm text-on-surface-secondary">
                Atividade vinculada
              </label>
              <select
                id="fw-focus-block"
                value={linkedFocusBlockId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  const chosen = focusableBlocks.find((b) => b.id === nextId);
                  focusTimer.attachContext({
                    blockId: chosen?.id ?? null,
                    blockTitle: chosen?.title ?? null,
                    semesterId,
                    dateKey: windowContext.dateKey,
                    windowContext,
                  });
                }}
                className="w-full min-h-[40px] px-sm py-xs bg-surface border border-outline rounded-md font-body text-body-md text-on-surface"
              >
                <option value="">Sessão livre nesta janela</option>
                {linkedFocusBlockId &&
                !focusableBlocks.some((b) => b.id === linkedFocusBlockId) &&
                focusState.blockTitle ? (
                  <option value={linkedFocusBlockId}>{focusState.blockTitle}</option>
                ) : null}
                {focusableBlocks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.startTime} – {b.endTime} • {b.title}
                  </option>
                ))}
              </select>
              {linkedBlock ? (
                <p className="font-label text-label-sm text-primary tabular-nums">
                  {linkedBlock.loggedMinutes > 0
                    ? `Total registrado neste bloco: ${linkedBlock.loggedMinutes} min`
                    : "O tempo finalizado será salvo neste bloco."}
                </p>
              ) : null}
            </div>

            {/* Opções de Tempo: 25 / 50 / 90 / Livre */}
            <div
              role="tablist"
              aria-label="Duração do bloco de foco"
              className="w-full grid grid-cols-4 p-xs bg-surface-subtle border border-outline rounded-md gap-xs"
            >
              {([
                { id: 25 as const, label: "25 min" },
                { id: 50 as const, label: "50 min" },
                { id: 90 as const, label: "90 min" },
                { id: "free" as const, label: "Livre" },
              ]).map((opt) => (
                <button
                  key={String(opt.id)}
                  type="button"
                  role="tab"
                  aria-selected={focusPreset === opt.id}
                  onClick={() => handleSelectFocusPreset(opt.id)}
                  className={`relative isolate py-xs px-1 min-h-[38px] rounded-sm font-label text-label-md tabular-nums transition-colors duration-120 ease-out ${
                    focusPreset === opt.id
                      ? "text-on-surface"
                      : "text-on-surface-secondary hover:text-on-surface"
                  }`}
                >
                  {focusPreset === opt.id ? (
                    <SlidingPill layoutId="free-window-planner-seg-2" className="inset-0 -z-10 rounded-sm bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]" />
                  ) : null}
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col items-center gap-1 py-sm">
              <div className="text-[46px] leading-none font-semibold tracking-tight text-on-surface tabular-nums">
                {mins}:{secs}
              </div>
              <span className="inline-flex items-center gap-xs font-label text-label-sm text-on-surface-secondary">
                {running ? (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                ) : null}
                {focusPreset === "free" ? "Cronômetro progressivo" : "Temporizador regressivo"}
              </span>
            </div>

            <div className="flex items-center gap-sm w-full">
              <button
                type="button"
                onClick={() => focusTimer.toggle()}
                className="flex-1 inline-flex items-center justify-center gap-xs px-page-margin py-sm min-h-[42px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90"
              >
                <m.span
                  key={running ? "pause" : "play"}
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={SPRING_SNAPPY}
                  className="inline-flex"
                >
                  {running ? (
                    <Pause className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <Play className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  )}
                </m.span>
                {running ? (
                  <>
                    <span>Pausar</span>
                  </>
                ) : (
                  <>
                    <span>{!canStartTimer ? "Reiniciar" : elapsedSeconds > 0 ? "Retomar" : "Iniciar"}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleSelectFocusPreset(focusPreset)}
                aria-label="Resetar cronômetro"
                className="inline-flex items-center justify-center w-11 h-11 bg-surface-card text-on-surface-secondary border border-outline rounded-md hover:bg-surface-subtle hover:text-on-surface"
              >
                <RotateCcw className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <AnimatePresence initial={false}>
            {elapsedSeconds > 0 && !isReadOnly ? (
              <m.button
                key="finish-focus"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: FADE_EXIT }}
                transition={FADE}
                type="button"
                disabled={finishingFocus}
                onClick={() => void handleFinishFocusSession()}
                className="w-full inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-surface-subtle border border-outline rounded-md font-label text-body-medium text-on-surface hover:bg-outline/40 disabled:opacity-45"
              >
                <CheckCircle2 className="w-4 h-4 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>{finishingFocus ? "Registrando..." : "Finalizar e registrar tempo estudado"}</span>
              </m.button>
            ) : null}
            </AnimatePresence>

            {focusSnapshot.hasSession ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center gap-xs px-md py-xs min-h-[36px] rounded-md font-label text-label-md text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface"
              >
                <Minimize2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Minimizar e continuar navegando</span>
              </button>
            ) : null}

            {reviewCtaId ? (
              <div className="w-full bg-warning-container border border-outline rounded-lg p-md flex items-center justify-between gap-sm">
                <span className="font-body text-body-md text-on-surface">
                  Deseja concluir a revisão espaçada vinculada?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onToggleReview(reviewCtaId);
                    onNotify?.("Revisão espaçada marcada como feita.");
                    setReviewCtaId(null);
                  }}
                  className="px-sm py-1.5 bg-primary text-on-primary rounded-md font-label text-label-sm shrink-0 hover:opacity-90"
                >
                  Concluir
                </button>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </AdaptivePanel>
  );
}
