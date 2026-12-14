import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { formatShortPtDate, toDateKey } from "../lib/dateUtils";
import { formatErrorMessage } from "../lib/errorUtils";
import { MAX_TOPICS_PER_BATCH, parseTopicTitles } from "../lib/topicTitlesParser";
import type { Exam, StudyTopic, Subject } from "../types/domain";
import { ModalSheet } from "./ModalSheet";

interface StudyTopicModalProps {
  open: boolean;
  semesterId: string;
  defaultSubjectId?: string;
  defaultExamId?: string | null;
  defaultTitle?: string;
  sourceNoteTitle?: string;
  subjects: Subject[];
  exams?: Exam[];
  onClose: () => void;
  /** One payload per line of the "Tema / Conteúdo" field. */
  onSave: (
    payloads: Omit<StudyTopic, "id">[],
    options?: { resolveSourceNote?: boolean },
  ) => Promise<void>;
}

export function StudyTopicModal({
  open,
  semesterId,
  defaultSubjectId,
  defaultExamId,
  defaultTitle,
  sourceNoteTitle,
  subjects,
  exams = [],
  onClose,
  onSave,
}: StudyTopicModalProps) {
  const [subjectId, setSubjectId] = useState("");
  const [examId, setExamId] = useState("");
  const [title, setTitle] = useState("");
  const [studiedAt, setStudiedAt] = useState(toDateKey(new Date()));
  const [resolveSourceNote, setResolveSourceNote] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const prevOpenRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const parsed = parseTopicTitles(title);
  const topicCount = parsed.titles.length;

  const subjectExams = useMemo(
    () =>
      exams
        .filter((e) => e.semesterId === semesterId && e.subjectId === subjectId)
        .slice()
        .sort((a, b) => a.examDate.localeCompare(b.examDate)),
    [exams, semesterId, subjectId],
  );

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (!justOpened) return;

    const initialSubjectId =
      defaultSubjectId && subjects.some((s) => s.id === defaultSubjectId)
        ? defaultSubjectId
        : (subjects[0]?.id ?? "");
    const initialExamValid =
      defaultExamId &&
      exams.some(
        (e) =>
          e.id === defaultExamId &&
          e.semesterId === semesterId &&
          e.subjectId === initialSubjectId,
      );

    setSubjectId(initialSubjectId);
    setExamId(initialExamValid ? defaultExamId : "");
    setTitle(defaultTitle ?? "");
    setStudiedAt(toDateKey(new Date()));
    setResolveSourceNote(Boolean(sourceNoteTitle));
    setError(null);
  }, [open, semesterId, defaultSubjectId, defaultExamId, defaultTitle, sourceNoteTitle, subjects, exams]);

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setError(null);
    if (!subjectId) {
      setError("Cadastre ou selecione uma disciplina.");
      return;
    }
    if (topicCount === 0) {
      setError("Informe o tema estudado.");
      return;
    }

    setSubmitting(true);
    try {
      await onSave(
        parsed.titles.map((topicTitle) => ({
          semesterId,
          subjectId,
          examId: examId || null,
          title: topicTitle,
          studiedAt,
        })),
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
      <form ref={formRef} onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-md">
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
            onChange={(e) => {
              const nextSubjectId = e.target.value;
              setSubjectId(nextSubjectId);
              if (
                examId &&
                !exams.some(
                  (ex) => ex.id === examId && ex.semesterId === semesterId && ex.subjectId === nextSubjectId,
                )
              ) {
                setExamId("");
              }
            }}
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

        {subjectExams.length > 0 ? (
          <div className="flex flex-col gap-xs">
            <label htmlFor="topic-exam" className="font-label text-label-md text-on-surface">
              Prova alvo (opcional)
            </label>
            <select
              id="topic-exam"
              value={examId}
              onChange={(e) => setExamId(e.target.value)}
              className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="">Geral da disciplina (sem prova específica)</option>
              {subjectExams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title} · {formatShortPtDate(ex.examDate)}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="flex flex-col gap-xs">
          <label htmlFor="topic-title" className="font-label text-label-md text-on-surface">
            Tema / Conteúdo
          </label>
          <textarea
            id="topic-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                formRef.current?.requestSubmit();
              }
            }}
            placeholder="Ex.: Abdome Agudo Perfurativo"
            rows={Math.min(8, Math.max(2, title.split("\n").length))}
            aria-describedby="topic-title-hint"
            required
            className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface resize-none focus:border-primary focus:outline-none"
          />
          <p id="topic-title-hint" className="font-label text-label-sm text-on-surface-secondary tabular-nums">
            {topicHint(parsed)}
          </p>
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
          {submitting
            ? "Gerando revisões..."
            : topicCount > 1
              ? `Salvar ${topicCount} temas e agendar revisões`
              : "Salvar e agendar revisões"}
        </button>
      </form>
    </ModalSheet>
  );
}

function topicHint(parsed: ReturnType<typeof parseTopicTitles>): string {
  const notes: string[] = [];
  if (parsed.duplicates > 0) {
    notes.push(parsed.duplicates === 1 ? "1 repetido ignorado" : `${parsed.duplicates} repetidos ignorados`);
  }
  if (parsed.tooShort.length > 0) {
    notes.push(
      parsed.tooShort.length === 1 ? "1 linha curta ignorada" : `${parsed.tooShort.length} linhas curtas ignoradas`,
    );
  }
  if (parsed.overLimit > 0) notes.push(`máximo de ${MAX_TOPICS_PER_BATCH} por vez`);

  const count = parsed.titles.length;
  const head =
    count > 1 ? `${count} temas, um por linha` : "Para registrar vários, coloque um tema por linha";
  return notes.length > 0 ? `${head} · ${notes.join(" · ")}` : `${head}.`;
}
