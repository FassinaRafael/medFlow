import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarCheck2, Check, Clock, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";
import {
  formatShortPtDate,
  getIsoWeekday,
  getWeekdayMediumName,
  parseDateKey,
  timeToMinutes,
  toDateKey,
} from "../lib/dateUtils";
import { formatErrorMessage } from "../lib/errorUtils";
import {
  generateExamPrepSuggestions,
  getDefaultPrepDateKey,
  type ExamPrepSuggestion,
} from "../lib/examPrepEngine";
import { computeExamReadiness, getDaysUntilExam } from "../lib/studyEngine";
import type {
  ClassSession,
  DayOfWeek,
  Exam,
  FreeWindowBlock,
  Semester,
  SpacedReview,
  StudyFormat,
  StudyTopic,
  Subject,
} from "../types/domain";
import { useRetainedValue } from "../hooks/useRetainedValue";
import { AdaptivePanel } from "./AdaptivePanel";
import { ExamTopicsReadiness } from "./ExamTopicsReadiness";

interface ExamPrepSheetProps {
  open: boolean;
  exam: Exam | null;
  semester: Semester | undefined;
  isReadOnly?: boolean;
  subjects: Subject[];
  classes: ClassSession[];
  topics: StudyTopic[];
  reviews: SpacedReview[];
  existingBlocks: FreeWindowBlock[];
  onClose: () => void;
  onSaveBlocks: (inputs: Array<Omit<FreeWindowBlock, "id" | "createdAt">>) => Promise<void>;
  onAddTopicForExam?: (exam: Exam) => void;
}

interface ExamPrepDraftItem {
  id: string;
  title: string;
  dateKey: string;
  startTime: string;
  endTime: string;
  studyFormat: StudyFormat;
  reviewId: string | null;
  isManual: boolean;
  selected: boolean;
}

const FORMAT_LABELS: Record<StudyFormat, string> = {
  theory: "Teoria",
  questions: "Questões",
  summary: "Resumo",
  flashcards: "Flashcards",
};

function validateDraftItem(item: ExamPrepDraftItem): string | null {
  if (item.title.trim().length < 2) {
    return "Informe um título com ao menos 2 caracteres.";
  }
  const isoDay = getIsoWeekday(parseDateKey(item.dateKey));
  if (isoDay > 5) {
    return "Escolha um dia útil (segunda a sexta).";
  }
  const startMin = timeToMinutes(item.startTime);
  const endMin = timeToMinutes(item.endTime);
  if (endMin - startMin < 15) {
    return "Horário final deve ser pelo menos 15 min após o início.";
  }
  return null;
}

export function ExamPrepSheet({
  open: openProp,
  exam: examProp,
  semester,
  isReadOnly = false,
  subjects,
  classes,
  topics,
  reviews,
  existingBlocks,
  onClose,
  onSaveBlocks,
  onAddTopicForExam,
}: ExamPrepSheetProps) {
  const open = openProp && Boolean(examProp);
  // Keep the last exam while the exit animation runs.
  const exam = useRetainedValue(open ? examProp : null);
  const todayKey = toDateKey(new Date());
  const subject = exam ? subjects.find((s) => s.id === exam.subjectId) : undefined;

  const readiness = useMemo(
    () => (exam ? computeExamReadiness(exam, topics, reviews, todayKey) : null),
    [exam, topics, reviews, todayKey],
  );

  const suggestions: ExamPrepSuggestion[] = useMemo(() => {
    if (!open || !exam) return [];
    return generateExamPrepSuggestions({
      exam,
      subject,
      semester,
      classes,
      topics,
      reviews,
      existingBlocks,
      todayKey,
      maxSuggestions: 4,
    });
  }, [open, exam, subject, semester, classes, topics, reviews, existingBlocks, todayKey]);

  const [draftItems, setDraftItems] = useState<ExamPrepDraftItem[]>([]);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const prevOpenRef = useRef(false);
  const prevExamIdRef = useRef<string | null>(null);

  useEffect(() => {
    const examId = exam?.id ?? null;
    const justOpened = open && !prevOpenRef.current;
    const examChanged = open && examId !== prevExamIdRef.current;
    prevOpenRef.current = open;
    prevExamIdRef.current = examId;
    if (!justOpened && !examChanged) return;

    setDraftItems(
      suggestions.map((s) => ({
        id: s.id,
        title: s.title,
        dateKey: s.dateKey,
        startTime: s.startTime,
        endTime: s.endTime,
        studyFormat: s.studyFormat,
        reviewId: s.reviewId,
        isManual: false,
        selected: true,
      })),
    );
    setEditingItemId(null);
    setError(null);
  }, [open, exam?.id, suggestions]);

  if (!exam) return null;

  const daysLeft = getDaysUntilExam(exam.examDate, todayKey);
  const selectedItems = draftItems.filter((item) => item.selected);
  const selectedCount = selectedItems.length;

  const toggleItemSelected = (id: string): void => {
    if (isReadOnly) return;
    setDraftItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, selected: !item.selected } : item)),
    );
  };

  const updateItemField = <K extends keyof ExamPrepDraftItem>(
    id: string,
    field: K,
    value: ExamPrepDraftItem[K],
  ): void => {
    setDraftItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item)),
    );
  };

  const handleAddManualBlock = (): void => {
    if (isReadOnly) return;
    const manualId = `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const defaultDateKey = getDefaultPrepDateKey(exam.examDate, todayKey);
    const nextItem: ExamPrepDraftItem = {
      id: manualId,
      title: `Revisão — ${subject?.name ?? exam.title}`,
      dateKey: defaultDateKey,
      startTime: "14:00",
      endTime: "15:00",
      studyFormat: "questions",
      reviewId: null,
      isManual: true,
      selected: true,
    };
    setDraftItems((prev) => [...prev, nextItem]);
    setEditingItemId(manualId);
    setError(null);
  };

  const handleRemoveItem = (id: string): void => {
    setDraftItems((prev) => prev.filter((item) => item.id !== id));
    if (editingItemId === id) {
      setEditingItemId(null);
    }
  };

  const handleConfirm = async (): Promise<void> => {
    if (isReadOnly || !semester || selectedCount === 0) return;

    for (const item of selectedItems) {
      const invalidMsg = validateDraftItem(item);
      if (invalidMsg) {
        setError(`${item.title || "Bloco"}: ${invalidMsg}`);
        setEditingItemId(item.id);
        return;
      }
    }

    setSubmitting(true);
    setError(null);
    try {
      const payloads: Array<Omit<FreeWindowBlock, "id" | "createdAt">> = selectedItems.map(
        (item) => ({
          semesterId: semester.id,
          dayOfWeek: getIsoWeekday(parseDateKey(item.dateKey)) as DayOfWeek,
          startTime: item.startTime,
          endTime: item.endTime,
          category: item.reviewId ? "review" : "study",
          title: item.title.trim(),
          recurrence: "once",
          dateKey: item.dateKey,
          subjectId: exam.subjectId,
          studyFormat: item.studyFormat,
          examId: exam.id,
          reviewId: item.reviewId,
          subtypeLabel: "Véspera de prova",
          notes: `Preparo para ${exam.title}`,
          completedDates: [],
          loggedMinutes: 0,
          focusLogs: {},
        }),
      );

      await onSaveBlocks(payloads);
      onClose();
    } catch (err) {
      setError(formatErrorMessage(err, "Erro ao salvar plano de véspera."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdaptivePanel
      open={open}
      onClose={onClose}
      labelledBy="exam-prep-title"
      drawerWidthClass="lg:w-[460px]"
    >
      <header className="px-page-margin py-md lg:px-lg border-b border-outline flex items-start justify-between gap-sm shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-xs text-primary mb-xxs">
            <Sparkles className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="font-label text-label-sm uppercase tracking-[0.04em]">
              Plano de Véspera
            </span>
          </div>
          <h2 id="exam-prep-title" className="font-title text-title-md text-on-surface truncate">
            {subject?.name ?? "Disciplina"}
          </h2>
          <p className="font-body text-body-md text-on-surface-secondary mt-xxs tabular-nums">
            {exam.title} · {formatShortPtDate(exam.examDate)} (
            {daysLeft <= 0 ? "Hoje" : `em ${daysLeft} dia${daysLeft === 1 ? "" : "s"}`})
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar plano de véspera"
          className="p-2 -mr-2 rounded-md text-on-surface-secondary hover:bg-surface-subtle shrink-0"
        >
          <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto px-page-margin py-md lg:px-lg flex flex-col gap-md">
        {error ? (
          <p role="alert" className="px-md py-sm rounded-md bg-error-container text-error font-body text-body-md">
            {error}
          </p>
        ) : null}

        {readiness ? (
          <ExamTopicsReadiness
            readiness={readiness}
            todayKey={todayKey}
            onAddTopic={!isReadOnly && onAddTopicForExam ? () => onAddTopicForExam(exam) : undefined}
          />
        ) : null}

        <div className="flex items-start justify-between gap-sm flex-wrap">
          <p className="font-body text-body-md text-on-surface-secondary flex-1 min-w-[200px]">
            Sugestões priorizam os horários livres mais próximos da prova. Você pode ajustar data e horário ou criar blocos manuais.
          </p>
          {!isReadOnly && daysLeft >= 0 ? (
            <button
              type="button"
              onClick={handleAddManualBlock}
              className="inline-flex items-center gap-xs px-sm py-xs min-h-[36px] rounded-md bg-primary-container text-primary font-label text-label-md hover:opacity-85 shrink-0"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Bloco manual</span>
            </button>
          ) : null}
        </div>

        {isReadOnly ? (
          <div className="bg-surface-subtle border border-outline rounded-md p-md text-center">
            <p className="font-body text-body-md text-on-surface-secondary">
              Período arquivado · Planejamento de véspera disponível apenas para períodos ativos.
            </p>
          </div>
        ) : daysLeft < 0 ? (
          <div className="bg-surface-subtle border border-outline rounded-md p-md text-center">
            <p className="font-body text-body-md text-on-surface-secondary">
              Esta prova já passou. Planeje blocos de véspera para provas futuras.
            </p>
          </div>
        ) : draftItems.length === 0 ? (
          <div className="bg-surface-subtle border border-outline rounded-md p-md text-center flex flex-col items-center gap-sm">
            <p className="font-body text-body-md text-on-surface-secondary">
              {daysLeft === 0
                ? "Esta prova ocorre hoje — use \"Bloco manual\" se quiser reservar um horário específico."
                : "Nenhuma janela livre automática restante antes desta prova. Adicione um bloco manual na data e horário que preferir."}
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-sm">
            {draftItems.map((item) => {
              const isEditing = editingItemId === item.id;
              const isoDay = getIsoWeekday(parseDateKey(item.dateKey));
              const weekdayLabel =
                isoDay <= 5
                  ? getWeekdayMediumName(isoDay as DayOfWeek)
                  : isoDay === 6
                    ? "Sáb"
                    : "Dom";
              const dayLabel = `${weekdayLabel}, ${formatShortPtDate(item.dateKey)}`;
              const durationMinutes = Math.max(
                0,
                timeToMinutes(item.endTime) - timeToMinutes(item.startTime),
              );
              const inlineIssue = isEditing ? validateDraftItem(item) : null;

              return (
                <li
                  key={item.id}
                  className={`border rounded-md overflow-hidden transition-colors duration-120 ease-out ${
                    item.selected
                      ? "bg-primary-container/20 border-primary"
                      : "bg-surface-card border-outline"
                  }`}
                >
                  <div className="p-md flex items-start gap-sm">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={item.selected}
                      aria-label={`Selecionar ${item.title}`}
                      disabled={isReadOnly}
                      onClick={() => toggleItemSelected(item.id)}
                      className="mt-0.5 p-0.5 rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary shrink-0"
                    >
                      <span
                        className={`w-5 h-5 rounded-sm flex items-center justify-center border transition-colors ${
                          item.selected
                            ? "bg-primary border-primary text-on-primary"
                            : "bg-surface-card border-outline-dashed"
                        }`}
                      >
                        {item.selected ? (
                          <Check className="w-3.5 h-3.5" strokeWidth={2.25} aria-hidden="true" />
                        ) : null}
                      </span>
                    </button>

                    <div className="min-w-0 flex-1 flex flex-col gap-xs">
                      <div className="flex items-center justify-between gap-sm flex-wrap">
                        <span className="font-label text-label-md text-on-surface">
                          {dayLabel}
                        </span>
                        <span className="px-sm py-xxs rounded-full bg-surface-subtle border border-outline font-label text-label-sm text-on-surface-secondary">
                          {FORMAT_LABELS[item.studyFormat]}
                        </span>
                      </div>

                      <p className="font-title text-title-md text-on-surface">{item.title}</p>

                      <div className="flex items-center justify-between gap-sm flex-wrap">
                        <div className="flex items-center gap-xs font-label text-label-sm text-on-surface-secondary tabular-nums">
                          <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span>
                            {item.startTime}–{item.endTime} ({durationMinutes} min)
                          </span>
                        </div>

                        <div className="flex items-center gap-xs">
                          <button
                            type="button"
                            onClick={() => setEditingItemId(isEditing ? null : item.id)}
                            className="inline-flex items-center gap-xxs px-xs py-xxs rounded-sm font-label text-label-sm text-primary hover:bg-primary-container"
                          >
                            <Pencil className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                            <span>{isEditing ? "Fechar ajuste" : "Ajustar"}</span>
                          </button>

                          {item.isManual ? (
                            <button
                              type="button"
                              aria-label={`Remover ${item.title}`}
                              onClick={() => handleRemoveItem(item.id)}
                              className="inline-flex items-center justify-center w-7 h-7 rounded-sm text-on-surface-secondary hover:bg-error-container hover:text-error"
                            >
                              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>

                  {isEditing && !isReadOnly ? (
                    <div className="px-md pb-md pt-sm border-t border-outline/60 bg-surface-card flex flex-col gap-sm">
                      <div className="flex flex-col gap-xs">
                        <label
                          htmlFor={`prep-title-${item.id}`}
                          className="font-label text-label-sm text-on-surface-secondary"
                        >
                          Título do bloco
                        </label>
                        <input
                          id={`prep-title-${item.id}`}
                          type="text"
                          value={item.title}
                          onChange={(e) => updateItemField(item.id, "title", e.target.value)}
                          className="w-full px-sm py-xs bg-surface border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-sm">
                        <div className="flex flex-col gap-xs">
                          <label
                            htmlFor={`prep-date-${item.id}`}
                            className="font-label text-label-sm text-on-surface-secondary"
                          >
                            Data
                          </label>
                          <input
                            id={`prep-date-${item.id}`}
                            type="date"
                            min={todayKey}
                            max={exam.examDate}
                            value={item.dateKey}
                            onChange={(e) => updateItemField(item.id, "dateKey", e.target.value)}
                            className="w-full px-sm py-xs bg-surface border border-outline rounded-md font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-col gap-xs">
                          <label
                            htmlFor={`prep-format-${item.id}`}
                            className="font-label text-label-sm text-on-surface-secondary"
                          >
                            Formato
                          </label>
                          <select
                            id={`prep-format-${item.id}`}
                            value={item.studyFormat}
                            onChange={(e) =>
                              updateItemField(item.id, "studyFormat", e.target.value as StudyFormat)
                            }
                            className="w-full px-sm py-xs bg-surface border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                          >
                            {(Object.keys(FORMAT_LABELS) as StudyFormat[]).map((fmt) => (
                              <option key={fmt} value={fmt}>
                                {FORMAT_LABELS[fmt]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-sm">
                        <div className="flex flex-col gap-xs">
                          <label
                            htmlFor={`prep-start-${item.id}`}
                            className="font-label text-label-sm text-on-surface-secondary"
                          >
                            Início
                          </label>
                          <input
                            id={`prep-start-${item.id}`}
                            type="time"
                            value={item.startTime}
                            onChange={(e) => updateItemField(item.id, "startTime", e.target.value)}
                            className="w-full px-sm py-xs bg-surface border border-outline rounded-md font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-col gap-xs">
                          <label
                            htmlFor={`prep-end-${item.id}`}
                            className="font-label text-label-sm text-on-surface-secondary"
                          >
                            Fim
                          </label>
                          <input
                            id={`prep-end-${item.id}`}
                            type="time"
                            value={item.endTime}
                            onChange={(e) => updateItemField(item.id, "endTime", e.target.value)}
                            className="w-full px-sm py-xs bg-surface border border-outline rounded-md font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                          />
                        </div>
                      </div>

                      {inlineIssue ? (
                        <p role="alert" className="font-label text-label-sm text-error">
                          {inlineIssue}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {!isReadOnly && draftItems.length > 0 ? (
        <footer className="px-page-margin py-md lg:px-lg border-t border-outline shrink-0 flex items-center gap-sm">
          <button
            type="button"
            onClick={onClose}
            className="px-md py-sm min-h-[42px] rounded-md bg-surface-subtle border border-outline font-label text-body-medium text-on-surface hover:bg-surface-card"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={submitting || selectedCount === 0}
            onClick={() => void handleConfirm()}
            className="flex-1 inline-flex items-center justify-center gap-xs px-md py-sm min-h-[42px] rounded-md bg-primary text-on-primary font-label text-body-medium hover:opacity-90 disabled:opacity-45"
          >
            <CalendarCheck2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>
              {submitting
                ? "Agendando..."
                : `Confirmar ${selectedCount} bloco${selectedCount === 1 ? "" : "s"} na Grade`}
            </span>
          </button>
        </footer>
      ) : null}
    </AdaptivePanel>
  );
}
