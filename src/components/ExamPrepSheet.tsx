import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarCheck2, Check, Clock, Sparkles, X } from "lucide-react";
import { formatShortPtDate, getWeekdayMediumName, toDateKey } from "../lib/dateUtils";
import { formatErrorMessage } from "../lib/errorUtils";
import { generateExamPrepSuggestions, type ExamPrepSuggestion } from "../lib/examPrepEngine";
import { getDaysUntilExam } from "../lib/studyEngine";
import type {
  ClassSession,
  Exam,
  FreeWindowBlock,
  Semester,
  SpacedReview,
  StudyTopic,
  Subject,
} from "../types/domain";
import { AdaptivePanel } from "./AdaptivePanel";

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
}

export function ExamPrepSheet({
  open,
  exam,
  semester,
  isReadOnly = false,
  subjects,
  classes,
  topics,
  reviews,
  existingBlocks,
  onClose,
  onSaveBlocks,
}: ExamPrepSheetProps) {
  const todayKey = toDateKey(new Date());
  const subject = exam ? subjects.find((s) => s.id === exam.subjectId) : undefined;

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

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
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

    setSelectedIds(suggestions.map((s) => s.id));
    setError(null);
  }, [open, exam?.id, suggestions]);

  if (!open || !exam) return null;

  const daysLeft = getDaysUntilExam(exam.examDate, todayKey);
  const selectedCount = selectedIds.length;

  const toggleSuggestion = (id: string): void => {
    if (isReadOnly) return;
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleConfirm = async (): Promise<void> => {
    if (isReadOnly || !semester || selectedCount === 0) return;
    const picked = suggestions.filter((s) => selectedIds.includes(s.id));
    if (picked.length === 0) return;

    setSubmitting(true);
    setError(null);
    try {
      const payloads: Array<Omit<FreeWindowBlock, "id" | "createdAt">> = picked.map((s) => ({
        semesterId: semester.id,
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime,
        endTime: s.endTime,
        category: s.reviewId ? "review" : "study",
        title: s.title,
        recurrence: "once",
        dateKey: s.dateKey,
        subjectId: s.subjectId,
        studyFormat: s.studyFormat,
        examId: s.examId,
        reviewId: s.reviewId,
        subtypeLabel: "Véspera de prova",
        notes: `Preparo para ${exam.title}`,
        completedDates: [],
        loggedMinutes: 0,
        focusLogs: {},
      }));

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

        <p className="font-body text-body-md text-on-surface-secondary">
          Blocos sugeridos automaticamente nas janelas livres da sua Grade antes da prova, priorizando revisões pendentes da disciplina.
        </p>

        {isReadOnly ? (
          <div className="bg-surface-subtle border border-outline rounded-md p-md text-center">
            <p className="font-body text-body-md text-on-surface-secondary">
              Período arquivado · Planejamento de véspera disponível apenas para períodos ativos.
            </p>
          </div>
        ) : daysLeft <= 0 ? (
          <div className="bg-surface-subtle border border-outline rounded-md p-md text-center">
            <p className="font-body text-body-md text-on-surface-secondary">
              Esta prova ocorre hoje ou já passou. Planeje blocos de véspera para provas futuras.
            </p>
          </div>
        ) : suggestions.length === 0 ? (
          <div className="bg-surface-subtle border border-outline rounded-md p-md text-center">
            <p className="font-body text-body-md text-on-surface-secondary">
              Nenhuma janela livre disponível nos dias úteis anteriores a esta prova, ou todas já possuem blocos alocados.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-sm">
            {suggestions.map((item) => {
              const checked = selectedIds.includes(item.id);
              const dayLabel = `${getWeekdayMediumName(item.dayOfWeek)}, ${formatShortPtDate(item.dateKey)}`;

              return (
                <li key={item.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    disabled={isReadOnly}
                    onClick={() => toggleSuggestion(item.id)}
                    className={`w-full text-left border rounded-md p-md flex items-start gap-md transition-colors duration-120 ease-out disabled:opacity-60 ${
                      checked
                        ? "bg-primary-container/25 border-primary"
                        : "bg-surface-card border-outline hover:bg-surface-subtle"
                    }`}
                  >
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-sm flex items-center justify-center shrink-0 border transition-colors ${
                        checked
                          ? "bg-primary border-primary text-on-primary"
                          : "bg-surface-card border-outline-dashed"
                      }`}
                    >
                      {checked ? <Check className="w-3.5 h-3.5" strokeWidth={2.25} aria-hidden="true" /> : null}
                    </span>

                    <div className="min-w-0 flex-1 flex flex-col gap-xs">
                      <div className="flex items-center justify-between gap-sm flex-wrap">
                        <span className="font-label text-label-md text-on-surface">
                          {dayLabel}
                        </span>
                        <span className="px-sm py-xxs rounded-full bg-surface-subtle border border-outline font-label text-label-sm text-on-surface-secondary">
                          {item.formatLabel}
                        </span>
                      </div>

                      <p className="font-title text-title-md text-on-surface">{item.title}</p>

                      <div className="flex items-center gap-xs font-label text-label-sm text-on-surface-secondary tabular-nums">
                        <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span>
                          {item.startTime}–{item.endTime} ({item.durationMinutes} min)
                        </span>
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {!isReadOnly && suggestions.length > 0 ? (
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
