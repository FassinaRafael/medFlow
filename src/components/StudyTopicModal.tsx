import { useEffect, useRef, useState, type FormEvent } from "react";
import { toDateKey } from "../lib/dateUtils";
import { formatErrorMessage } from "../lib/errorUtils";
import type { StudyTopic, Subject } from "../types/domain";
import { ModalSheet } from "./ModalSheet";

interface StudyTopicModalProps {
  open: boolean;
  semesterId: string;
  defaultSubjectId?: string;
  defaultTitle?: string;
  sourceNoteTitle?: string;
  subjects: Subject[];
  onClose: () => void;
  onSave: (
    payload: Omit<StudyTopic, "id">,
    options?: { resolveSourceNote?: boolean },
  ) => Promise<void>;
}

export function StudyTopicModal({
  open,
  semesterId,
  defaultSubjectId,
  defaultTitle,
  sourceNoteTitle,
  subjects,
  onClose,
  onSave,
}: StudyTopicModalProps) {
  const [subjectId, setSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [studiedAt, setStudiedAt] = useState(toDateKey(new Date()));
  const [resolveSourceNote, setResolveSourceNote] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const prevOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (!justOpened) return;

    setSubjectId(
      defaultSubjectId && subjects.some((s) => s.id === defaultSubjectId)
        ? defaultSubjectId
        : (subjects[0]?.id ?? ""),
    );
    setTitle(defaultTitle ?? "");
    setStudiedAt(toDateKey(new Date()));
    setResolveSourceNote(Boolean(sourceNoteTitle));
    setError(null);
  }, [open, defaultSubjectId, defaultTitle, sourceNoteTitle, subjects]);

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setError(null);
    if (!subjectId) {
      setError("Cadastre ou selecione uma disciplina.");
      return;
    }
    if (title.trim().length < 2) {
      setError("Informe o tema estudado.");
      return;
    }

    setSubmitting(true);
    try {
      await onSave(
        {
          semesterId,
          subjectId,
          title: title.trim(),
          studiedAt,
        },
        { resolveSourceNote: Boolean(sourceNoteTitle && resolveSourceNote) },
      );
      onClose();
    } catch (err) {
      setError(formatErrorMessage(err, "Erro ao registrar tema."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Registrar tema estudado"
      subtitle="Vamos lembrar você de revisar amanhã, em 7 dias e em 15 dias"
    >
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
          <label htmlFor="topic-subject" className="font-label text-label-md text-on-surface">
            Disciplina
          </label>
          <select
            id="topic-subject"
            value={subjectId}
            disabled={subjects.length === 0}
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
          <label htmlFor="topic-title" className="font-label text-label-md text-on-surface">
            Tema / Conteúdo
          </label>
          <input
            id="topic-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex.: Abdome Agudo Perfurativo"
            required
            className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-xs">
          <label htmlFor="topic-date" className="font-label text-label-md text-on-surface">
            Data do estudo inicial
          </label>
          <input
            id="topic-date"
            type="date"
            value={studiedAt}
            onChange={(e) => setStudiedAt(e.target.value)}
            required
            className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
          />
        </div>

        {sourceNoteTitle ? (
          <label className="inline-flex items-start gap-sm px-md py-sm rounded-md bg-surface-subtle border border-outline cursor-pointer">
            <input
              type="checkbox"
              checked={resolveSourceNote}
              onChange={(e) => setResolveSourceNote(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded-sm border-outline-dashed text-primary focus:ring-primary"
            />
            <span className="font-body text-body-md text-on-surface">
              Marcar dúvida do caderno como resolvida (remover #pesquisar)
            </span>
          </label>
        ) : null}

        <button
          type="submit"
          disabled={submitting || subjects.length === 0}
          className="w-full inline-flex items-center justify-center px-page-margin py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
        >
          {submitting ? "Gerando revisões..." : "Salvar e agendar revisões"}
        </button>
      </form>
    </ModalSheet>
  );
}
