import { useEffect, useState, type FormEvent } from "react";
import { BadgeCheck, History, Plus, Trash2 } from "lucide-react";
import { summarizeSubjectMastery } from "../lib/topicMastery";
import { DEFAULT_MAX_ABSENCES } from "../lib/attendanceEngine";
import { formatDayMonthNumeric, formatShortPtDate } from "../lib/dateUtils";
import { formatErrorMessage } from "../lib/errorUtils";
import type { ColorToken, Exam, SpacedReview, StudyTopic, Subject } from "../types/domain";
import { ModalSheet } from "./ModalSheet";

interface SubjectModalProps {
  open: boolean;
  semesterId: string;
  initialSubject: Subject | null;
  topics: StudyTopic[];
  reviews?: SpacedReview[];
  exams?: Exam[];
  isReadOnly: boolean;
  onClose: () => void;
  onSave: (payload: Omit<Subject, "id"> & { id?: string }) => Promise<void>;
  onDelete?: (subjectId: string) => Promise<void>;
  onQuickAddTopic?: (subjectId: string) => void;
  onDeleteTopic?: (topicId: string) => Promise<void>;
  onUpdateTopicExam?: (topicId: string, examId: string | null) => Promise<void>;
  onOpenAttendanceHistory?: (subjectId: string) => void;
}

export function SubjectModal({
  open,
  semesterId,
  initialSubject,
  topics,
  reviews = [],
  exams = [],
  isReadOnly,
  onClose,
  onSave,
  onDelete,
  onQuickAddTopic,
  onDeleteTopic,
  onUpdateTopicExam,
  onOpenAttendanceHistory,
}: SubjectModalProps) {
  const [name, setName] = useState("");
  const [professor, setProfessor] = useState("");
  const [colorToken, setColorToken] = useState<ColorToken>("theory");
  const [targetTopicsCount, setTargetTopicsCount] = useState(10);
  const [maxAbsences, setMaxAbsences] = useState(DEFAULT_MAX_ABSENCES);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteSubject, setConfirmDeleteSubject] = useState(false);
  const [confirmDeleteTopicId, setConfirmDeleteTopicId] = useState<string | null>(null);
  const mastery = initialSubject ? summarizeSubjectMastery(initialSubject.id, topics, reviews) : null;
  const subjectExams = initialSubject
    ? exams
        .filter((e) => e.subjectId === initialSubject.id)
        .slice()
        .sort((a, b) => a.examDate.localeCompare(b.examDate))
    : [];

  useEffect(() => {
    if (!open) return;
    if (initialSubject) {
      setName(initialSubject.name);
      setProfessor(initialSubject.professor);
      setColorToken(initialSubject.colorToken);
      setTargetTopicsCount(initialSubject.targetTopicsCount);
      setMaxAbsences(initialSubject.maxAbsences ?? DEFAULT_MAX_ABSENCES);
    } else {
      setName("");
      setProfessor("");
      setColorToken("theory");
      setTargetTopicsCount(10);
      setMaxAbsences(DEFAULT_MAX_ABSENCES);
    }
    setError(null);
    setConfirmDeleteSubject(false);
    setConfirmDeleteTopicId(null);
  }, [open, initialSubject]);

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError("Informe o nome da disciplina.");
      return;
    }
    setSubmitting(true);
    try {
      await onSave({
        id: initialSubject?.id,
        semesterId,
        name: name.trim(),
        professor: professor.trim() || "A definir",
        colorToken,
        targetTopicsCount: Math.max(1, Number(targetTopicsCount) || 10),
        maxAbsences: Math.max(1, Math.min(60, Number(maxAbsences) || DEFAULT_MAX_ABSENCES)),
      });
      onClose();
    } catch (err) {
      setError(formatErrorMessage(err, "Erro ao salvar disciplina."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSubject = async (): Promise<void> => {
    if (!initialSubject || !onDelete) return;
    setError(null);
    setSubmitting(true);
    try {
      await onDelete(initialSubject.id);
      onClose();
    } catch (err) {
      setError(formatErrorMessage(err, "Erro ao excluir disciplina."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTopic = async (topicId: string): Promise<void> => {
    if (!onDeleteTopic) return;
    setError(null);
    setSubmitting(true);
    try {
      await onDeleteTopic(topicId);
      setConfirmDeleteTopicId(null);
    } catch (err) {
      setError(formatErrorMessage(err, "Erro ao remover tema."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={initialSubject ? initialSubject.name : "Nova disciplina"}
      subtitle={
        initialSubject
          ? describeMastery(mastery!)
          : "Vincular disciplina ao período ativo"
      }
    >
      <div className="flex flex-col gap-lg">
        {initialSubject ? (
          <section className="flex flex-col gap-sm">
            <div className="flex items-center justify-between gap-sm flex-wrap">
              <h3 className="font-title text-title-md text-on-surface">Temas estudados</h3>
              <div className="flex items-center gap-xs">
                {onOpenAttendanceHistory ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAttendanceHistory(initialSubject.id);
                    }}
                    className="inline-flex items-center gap-xs px-sm py-xs bg-surface-subtle border border-outline text-on-surface rounded-md font-label text-label-sm hover:bg-surface-card"
                  >
                    <History className="w-3.5 h-3.5 text-primary" strokeWidth={1.75} aria-hidden="true" />
                    <span>Histórico de frequência</span>
                  </button>
                ) : null}
                {!isReadOnly && onQuickAddTopic ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onQuickAddTopic(initialSubject.id);
                  }}
                  className="inline-flex items-center gap-xs px-sm py-xs bg-primary-container text-primary rounded-md font-label text-label-sm hover:opacity-85"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Novo tema</span>
                </button>
              ) : null}
              </div>
            </div>

            {topics.length === 0 ? (
              <p className="font-body text-body-md text-on-surface-secondary bg-surface border border-outline rounded-md p-md">
                Nenhum tema registrado nesta disciplina ainda.
              </p>
            ) : (
              <ul className="flex flex-col gap-xs lg:max-h-44 lg:overflow-y-auto">
                {topics.map((topic) => {
                  const isMastered = mastery?.masteredTopicIds.has(topic.id) ?? false;
                  const topicReviews = reviews
                    .filter((r) => r.topicId === topic.id)
                    .sort((a, b) => a.intervalDays - b.intervalDays);

                  return (
                    <li
                      key={topic.id}
                      className="bg-surface border border-outline rounded-md px-md py-sm flex items-center justify-between gap-sm"
                    >
                      <div className="min-w-0 flex flex-col gap-xs">
                        <p className="font-body text-body-medium text-on-surface truncate">
                          {topic.title}
                        </p>
                        {isMastered ? (
                          <span className="self-start inline-flex items-center gap-xs px-sm py-xxs rounded-full bg-primary-container text-on-primary-container font-label text-label-sm">
                            <BadgeCheck className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                            <span>Dominado</span>
                          </span>
                        ) : null}
                        <p className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                          Estudado em {formatShortPtDate(topic.studiedAt)}
                        </p>
                        {subjectExams.length > 0 ? (
                          !isReadOnly && onUpdateTopicExam ? (
                            <select
                              aria-label={`Prova vinculada ao tema ${topic.title}`}
                              value={topic.examId ?? ""}
                              onChange={(e) => {
                                const nextExamId = e.target.value || null;
                                void onUpdateTopicExam(topic.id, nextExamId).catch((err) => {
                                  setError(formatErrorMessage(err, "Erro ao vincular tema à prova."));
                                });
                              }}
                              className="self-start max-w-full bg-surface-card border border-outline rounded-sm px-xs py-0.5 font-label text-label-sm text-on-surface-secondary focus:border-primary focus:outline-none"
                            >
                              <option value="">Geral da disciplina</option>
                              {subjectExams.map((ex) => (
                                <option key={ex.id} value={ex.id}>
                                  Prova: {ex.title} · {formatShortPtDate(ex.examDate)}
                                </option>
                              ))}
                            </select>
                          ) : topic.examId ? (
                            (() => {
                              const linked = subjectExams.find((ex) => ex.id === topic.examId);
                              return linked ? (
                                <span className="self-start inline-flex items-center px-xs py-0.5 rounded-sm bg-surface-subtle font-label text-label-sm text-on-surface-secondary">
                                  Prova: {linked.title}
                                </span>
                              ) : null;
                            })()
                          ) : null
                        ) : null}
                        {topicReviews.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-xs">
                            {topicReviews.map((rev) => (
                              <span
                                key={rev.id}
                                className={`inline-flex items-center px-xs py-0.5 rounded-sm font-label text-label-sm tabular-nums ${
                                  rev.completedAt
                                    ? "bg-practice-container text-on-practice-container"
                                    : "bg-surface-subtle text-on-surface-secondary"
                                }`}
                              >
                                D+{rev.intervalDays} · {formatDayMonthNumeric(rev.dueDate)}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                      {!isReadOnly && onDeleteTopic ? (
                        confirmDeleteTopicId === topic.id ? (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void handleDeleteTopic(topic.id)}
                            className="px-sm py-xs min-h-[40px] inline-flex items-center justify-center rounded-md bg-error text-on-error font-label text-label-sm shrink-0 hover:opacity-90 disabled:opacity-45"
                          >
                            Confirmar
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => setConfirmDeleteTopicId(topic.id)}
                            aria-label={`Remover tema ${topic.title}`}
                            className="w-10 h-10 inline-flex items-center justify-center rounded-md text-on-surface-secondary hover:bg-error-container hover:text-error shrink-0 disabled:opacity-45"
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                          </button>
                        )
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ) : null}

        {!isReadOnly ? (
          <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-md">
            {error ? (
              <p role="alert" className="px-md py-sm rounded-md bg-error-container text-error font-body text-body-md">
                {error}
              </p>
            ) : null}

            <div className="flex flex-col gap-xs">
              <label htmlFor="sub-name" className="font-label text-label-md text-on-surface">
                Nome da disciplina
              </label>
              <input
                id="sub-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Clínica Médica II"
                required
                className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-xs">
              <label htmlFor="sub-prof" className="font-label text-label-md text-on-surface">
                Professor(a) principal
              </label>
              <input
                id="sub-prof"
                type="text"
                value={professor}
                onChange={(e) => setProfessor(e.target.value)}
                placeholder="Ex.: Prof. Marina Broschetti"
                className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-xs">
              <label htmlFor="sub-color" className="font-label text-label-md text-on-surface">
                Categoria visual
              </label>
              <select
                id="sub-color"
                value={colorToken}
                onChange={(e) => setColorToken(e.target.value as ColorToken)}
                className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="theory">Teórica (Índigo)</option>
                <option value="practice">Prática (Esmeralda)</option>
              </select>
            </div>

            <div className="flex flex-col gap-xs">
              <label htmlFor="sub-max-absences" className="font-label text-label-md text-on-surface">
                Limite de faltas no semestre
              </label>
              <input
                id="sub-max-absences"
                type="number"
                min={1}
                max={60}
                value={maxAbsences}
                onChange={(e) => setMaxAbsences(Number(e.target.value))}
                className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-sm pt-xs">
              {initialSubject && onDelete ? (
                confirmDeleteSubject ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleDeleteSubject()}
                    className="inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-error text-on-error rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>Confirmar exclusão</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setConfirmDeleteSubject(true)}
                    className="inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-error-container text-error rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>Excluir</span>
                  </button>
                )
              ) : null}
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 inline-flex items-center justify-center px-page-margin py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
              >
                {submitting ? "Salvando..." : initialSubject ? "Atualizar disciplina" : "Criar disciplina"}
              </button>
            </div>
          </form>
        ) : null}
      </div>
    </ModalSheet>
  );
}

function describeMastery(mastery: ReturnType<typeof summarizeSubjectMastery>): string {
  if (mastery.totalTopics === 0) return "Nenhum tema registrado ainda";
  const total = mastery.totalTopics === 1 ? "1 tema dominado" : `${mastery.totalTopics} temas dominados`;
  return `${mastery.masteredTopics} de ${total}`;
}
