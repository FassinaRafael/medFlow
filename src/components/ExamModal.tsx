import { useEffect, useRef, useState, type FormEvent } from "react";
import { Sparkles, Trash2 } from "lucide-react";
import { toDateKey } from "../lib/dateUtils";
import { formatErrorMessage } from "../lib/errorUtils";
import type { Exam, Subject } from "../types/domain";
import { ModalSheet } from "./ModalSheet";

interface ExamModalProps {
  open: boolean;
  semesterId: string;
  initialExam: Exam | null;
  subjects: Subject[];
  isReadOnly?: boolean;
  onClose: () => void;
  onSave: (payload: Omit<Exam, "id"> & { id?: string }) => Promise<void>;
  onDelete?: (examId: string) => Promise<void>;
  onPlanExamPrep?: (exam: Exam) => void;
}

export function ExamModal({
  open,
  semesterId,
  initialExam,
  subjects,
  isReadOnly = false,
  onClose,
  onSave,
  onDelete,
  onPlanExamPrep,
}: ExamModalProps) {
  const [subjectId, setSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [examDate, setExamDate] = useState(toDateKey(new Date()));
  const [examTime, setExamTime] = useState("08:00");
  const [room, setRoom] = useState("Sala a definir");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const prevOpenRef = useRef(false);
  const prevExamIdRef = useRef<string | null>(null);
  const todayKey = toDateKey(new Date());

  useEffect(() => {
    const examId = initialExam?.id ?? null;
    const justOpened = open && !prevOpenRef.current;
    const entityChanged = open && examId !== prevExamIdRef.current;
    prevOpenRef.current = open;
    prevExamIdRef.current = examId;
    if (!justOpened && !entityChanged) return;

    if (initialExam) {
      setSubjectId(initialExam.subjectId);
      setTitle(initialExam.title);
      setExamDate(initialExam.examDate);
      setExamTime(initialExam.examTime);
      setRoom(initialExam.room);
    } else {
      setSubjectId(subjects[0]?.id ?? "");
      setTitle("");
      setExamDate(toDateKey(new Date()));
      setExamTime("08:00");
      setRoom("Sala 102");
    }
    setError(null);
    setConfirmDelete(false);
  }, [open, initialExam, subjects]);

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (isReadOnly) return;
    setError(null);
    if (!subjectId) {
      setError("Selecione uma disciplina.");
      return;
    }
    if (title.trim().length < 2) {
      setError("Informe o título da prova.");
      return;
    }

    setSubmitting(true);
    try {
      await onSave({
        id: initialExam?.id,
        semesterId,
        subjectId,
        title: title.trim(),
        examDate,
        examTime,
        room: room.trim() || "Sala a definir",
      });
      onClose();
    } catch (err) {
      setError(formatErrorMessage(err, "Erro ao salvar prova."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (): Promise<void> => {
    if (isReadOnly || !initialExam || !onDelete) return;
    setError(null);
    setSubmitting(true);
    try {
      await onDelete(initialExam.id);
      onClose();
    } catch (err) {
      setError(formatErrorMessage(err, "Erro ao excluir prova."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalSheet open={open} onClose={onClose} title={initialExam ? "Editar prova" : "Agendar prova"}>
      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-md">
        {error ? (
          <p role="alert" className="px-md py-sm rounded-md bg-error-container text-error font-body text-body-md">
            {error}
          </p>
        ) : null}

        {subjects.length === 0 ? (
          <p role="status" className="px-md py-sm rounded-md bg-warning-container border border-outline text-warning font-body text-body-md">
            Cadastre ao menos uma disciplina na aba Estudos antes de continuar.
          </p>
        ) : null}

        <div className="flex flex-col gap-xs">
          <label htmlFor="exam-subject" className="font-label text-label-md text-on-surface">
            Disciplina
          </label>
          <select
            id="exam-subject"
            value={subjectId}
            disabled={isReadOnly || subjects.length === 0}
            onChange={(e) => setSubjectId(e.target.value)}
            className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none disabled:opacity-50"
          >
            {subjects.length === 0 ? (
              <option value="">Nenhuma disciplina cadastrada</option>
            ) : (
              subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="flex flex-col gap-xs">
          <label htmlFor="exam-title" className="font-label text-label-md text-on-surface">
            Título da avaliação
          </label>
          <input
            id="exam-title"
            type="text"
            value={title}
            disabled={isReadOnly}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex.: P1 Cirurgia Geral"
            required
            className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-sm">
          <div className="flex flex-col gap-xs">
            <label htmlFor="exam-date" className="font-label text-label-md text-on-surface">
              Data
            </label>
            <input
              id="exam-date"
              type="date"
              value={examDate}
              disabled={isReadOnly}
              onChange={(e) => setExamDate(e.target.value)}
              required
              className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-xs">
            <label htmlFor="exam-time" className="font-label text-label-md text-on-surface">
              Horário
            </label>
            <input
              id="exam-time"
              type="time"
              value={examTime}
              disabled={isReadOnly}
              onChange={(e) => setExamTime(e.target.value)}
              required
              className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col gap-xs">
          <label htmlFor="exam-room" className="font-label text-label-md text-on-surface">
            Local / Sala
          </label>
          <input
            id="exam-room"
            type="text"
            value={room}
            disabled={isReadOnly}
            onChange={(e) => setRoom(e.target.value)}
            placeholder="Ex.: Auditório B"
            className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
          />
        </div>

        {!isReadOnly && initialExam && onPlanExamPrep && initialExam.examDate > todayKey ? (
          <button
            type="button"
            onClick={() => {
              onClose();
              onPlanExamPrep(initialExam);
            }}
            className="w-full inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] rounded-md bg-primary-container text-primary font-label text-body-medium hover:opacity-85"
          >
            <Sparkles className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Planejar véspera na Grade</span>
          </button>
        ) : null}

        {!isReadOnly ? (
          <div className="flex items-center gap-sm pt-xs">
            {initialExam && onDelete ? (
              confirmDelete ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleDelete()}
                  className="inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-error text-on-error rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Confirmar exclusão</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-error-container text-error rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Excluir</span>
                </button>
              )
            ) : null}
            <button
              type="submit"
              disabled={submitting || subjects.length === 0}
              className="flex-1 inline-flex items-center justify-center px-page-margin py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
            >
              {submitting ? "Salvando..." : initialExam ? "Salvar prova" : "Agendar prova"}
            </button>
          </div>
        ) : null}
      </form>
    </ModalSheet>
  );
}
