import { useEffect, useRef, useState, type FormEvent } from "react";
import { BookPlus, Trash2 } from "lucide-react";
import { formatErrorMessage } from "../lib/errorUtils";
import type { FieldNote, PracticeLocation, Semester, Subject } from "../types/domain";
import { ModalSheet } from "./ModalSheet";
import { PatientPrivacyHint } from "./PatientPrivacyHint";
import { focusTextareaAt, NoteTemplatePicker } from "./NoteTemplatePicker";
import { insertNoteTemplate } from "../lib/noteTemplates";
import { noteDayKey } from "../lib/practiceTabEngine";
import { parseTags, reconcileSubjectForSemester } from "../lib/fieldNoteDraft";

export interface FieldNoteDefaultContext {
  semesterId?: string;
  subjectId?: string | null;
  locationId?: string | null;
  title?: string;
  /** Day of the practice the note is about (YYYY-MM-DD). */
  practiceDate?: string;
}

interface FieldNoteModalProps {
  open: boolean;
  /** Today (YYYY-MM-DD): default practice day of a new note. */
  todayKey: string;
  initialNote: FieldNote | null;
  defaultContext?: FieldNoteDefaultContext | null;
  activeSemesterId: string;
  semesters: Semester[];
  locations: PracticeLocation[];
  subjects: Subject[];
  onClose: () => void;
  onSave: (
    payload: Omit<FieldNote, "id" | "createdAt"> & { id?: string; createdAt?: string },
  ) => Promise<void>;
  onDelete?: (noteId: string) => Promise<void>;
  onConvertToTopic?: (note: FieldNote) => void;
}

export function FieldNoteModal({
  open,
  todayKey,
  initialNote,
  defaultContext = null,
  activeSemesterId,
  semesters,
  locations,
  subjects,
  onClose,
  onSave,
  onDelete,
  onConvertToTopic,
}: FieldNoteModalProps) {
  const [semesterId, setSemesterId] = useState(activeSemesterId);
  const [locationId, setLocationId] = useState<string>("");
  const [subjectId, setSubjectId] = useState<string>("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const contentRef = useRef<HTMLTextAreaElement | null>(null);
  const [tagsRaw, setTagsRaw] = useState("");
  const [researchLater, setResearchLater] = useState(false);
  const [practiceDate, setPracticeDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Read through a ref: a midnight tick must not reset a note being typed.
  const todayKeyRef = useRef(todayKey);
  todayKeyRef.current = todayKey;

  useEffect(() => {
    if (!open) return;
    if (initialNote) {
      setSemesterId(initialNote.semesterId);
      setLocationId(initialNote.locationId ?? "");
      setSubjectId(initialNote.subjectId ?? "");
      setTitle(initialNote.title);
      setContent(initialNote.content);
      setTagsRaw(initialNote.tags.join(", "));
      setResearchLater(initialNote.researchLater);
      setPracticeDate(noteDayKey(initialNote));
    } else {
      setSemesterId(defaultContext?.semesterId || activeSemesterId);
      setLocationId(
        defaultContext && defaultContext.locationId !== undefined
          ? (defaultContext.locationId ?? "")
          : "",
      );
      setSubjectId(defaultContext?.subjectId ?? "");
      setTitle(defaultContext?.title ?? "");
      setContent("");
      setTagsRaw("");
      setResearchLater(false);
      setPracticeDate(defaultContext?.practiceDate ?? todayKeyRef.current);
    }
    setError(null);
    setConfirmDelete(false);
  }, [open, initialNote, defaultContext, activeSemesterId]);

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setError(null);
    if (title.trim().length < 2) {
      setError("Informe o título do caso ou anotação.");
      return;
    }

    const parsedTags = parseTags(tagsRaw, researchLater);

    setSubmitting(true);
    try {
      await onSave({
        id: initialNote?.id,
        createdAt: initialNote?.createdAt,
        semesterId: semesterId || activeSemesterId,
        locationId: locationId || null,
        subjectId: subjectId || null,
        title: title.trim(),
        content: content.trim(),
        tags: parsedTags,
        researchLater,
        practiceDate: practiceDate || null,
        // Saving from the full form completes a quick capture.
        needsReview: false,
      });
      onClose();
    } catch (err) {
      setError(formatErrorMessage(err, "Erro ao salvar anotação."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (): Promise<void> => {
    if (!initialNote || !onDelete) return;
    setError(null);
    setSubmitting(true);
    try {
      await onDelete(initialNote.id);
      onClose();
    } catch (err) {
      setError(formatErrorMessage(err, "Erro ao excluir anotação."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={initialNote ? "Editar anotação clínica" : "Nova anotação clínica"}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-md">
        {error ? (
          <p role="alert" className="px-md py-sm rounded-md bg-error-container text-error font-body text-body-md">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col gap-xs">
          <label htmlFor="note-title" className="font-label text-label-md text-on-surface">
            Título do caso ou conduta
          </label>
          <input
            id="note-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex.: Conduta inicial em dor torácica"
            required
            className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-sm">
          <div className="flex flex-col gap-xs">
            <label htmlFor="note-location" className="font-label text-label-md text-on-surface">
              Local de prática
            </label>
            <select
              id="note-location"
              value={locationId}
              onChange={(e) => setLocationId(e.target.value)}
              className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="">Sem local</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-xs">
            <label htmlFor="note-semester" className="font-label text-label-md text-on-surface">
              Período
            </label>
            <select
              id="note-semester"
              value={semesterId}
              onChange={(e) => {
                const nextSemId = e.target.value;
                setSemesterId(nextSemId);
                setSubjectId(reconcileSubjectForSemester(subjectId || null, nextSemId, subjects) ?? "");
              }}
              className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
            >
              {semesters.map((sem) => (
                <option key={sem.id} value={sem.id}>
                  {sem.shortName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-xs">
          <label htmlFor="note-practice-date" className="font-label text-label-md text-on-surface">
            Dia da prática
          </label>
          <input
            id="note-practice-date"
            type="date"
            value={practiceDate}
            max={todayKey}
            onChange={(e) => setPracticeDate(e.target.value)}
            className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-xs">
          <label htmlFor="note-subject" className="font-label text-label-md text-on-surface">
            Disciplina (opcional)
          </label>
          <select
            id="note-subject"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
          >
            <option value="">Geral / Não vinculada</option>
            {subjects
              .filter((s) => s.semesterId === semesterId)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </select>
        </div>

        <div className="flex flex-col gap-xs">
          <label htmlFor="note-content" className="font-label text-label-md text-on-surface">
            Conduta, achados e pontos-chave
          </label>
          <NoteTemplatePicker
            onPick={(template) => {
              const insertion = insertNoteTemplate(content, template);
              setContent(insertion.content);
              focusTextareaAt(contentRef.current, insertion.caret);
            }}
          />
          <textarea
            ref={contentRef}
            id="note-content"
            rows={Math.min(12, Math.max(4, content.split("\n").length + 1))}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Descreva sinais clínicos, doses, conduta ou dúvidas da preceptoria..."
            aria-describedby="note-content-privacy"
            className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
          />
          <PatientPrivacyHint id="note-content-privacy" />
        </div>

        <div className="flex flex-col gap-xs">
          <label htmlFor="note-tags" className="font-label text-label-md text-on-surface">
            Tags (separadas por vírgula)
          </label>
          <input
            id="note-tags"
            type="text"
            value={tagsRaw}
            onChange={(e) => setTagsRaw(e.target.value)}
            placeholder="conduta, cirurgia, pesquisar"
            className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
          />
        </div>

        <label className="inline-flex items-center gap-sm cursor-pointer">
          <input
            type="checkbox"
            checked={researchLater}
            onChange={(e) => setResearchLater(e.target.checked)}
            className="w-4 h-4 rounded-sm border-outline-dashed text-primary focus:ring-primary"
          />
          <span className="font-body text-body-md text-on-surface">
            Marcar para pesquisar depois (#pesquisar)
          </span>
        </label>

        {initialNote && onConvertToTopic ? (
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              const parsedTags = parseTags(tagsRaw, researchLater);
              onClose();
              onConvertToTopic({
                ...initialNote,
                title: title.trim() || initialNote.title,
                content: content.trim(),
                semesterId: semesterId || initialNote.semesterId,
                subjectId: subjectId || null,
                locationId: locationId || null,
                tags: parsedTags,
                researchLater,
              });
            }}
            className="w-full inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-primary-container text-primary rounded-md font-label text-body-medium hover:opacity-85 disabled:opacity-45"
          >
            <BookPlus className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Virar tema de estudo (D+1/D+7/D+15)</span>
          </button>
        ) : null}

        <div className="flex items-center gap-sm pt-xs">
          {initialNote && onDelete ? (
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
            disabled={submitting}
            className="flex-1 inline-flex items-center justify-center px-page-margin py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
          >
            {submitting ? "Salvando..." : initialNote ? "Salvar alterações" : "Salvar anotação"}
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}
