import { useEffect, useRef, useState } from "react";
import { BookPlus, Plus, Trash2 } from "lucide-react";
import { PatientPrivacyHint } from "../PatientPrivacyHint";
import { focusTextareaAt, NoteTemplatePicker } from "../NoteTemplatePicker";
import type { FieldNoteDefaultContext } from "../FieldNoteModal";
import { insertNoteTemplate } from "../../lib/noteTemplates";
import {
  buildNotePayload,
  draftFromNote,
  isDraftUnchanged,
  mergeExternalNoteChange,
  resolveCommitTitle,
  type FieldNoteDraft,
  type FieldNotePayload,
} from "../../lib/fieldNoteDraft";
import { isResearchPending, noteDayKey } from "../../lib/practiceTabEngine";
import type { FieldNote, PracticeLocation, Semester, Subject } from "../../types/domain";

type SaveStatus = "idle" | "saving" | "saved" | "short_title" | "error" | "delete_error";

interface PracticeNoteEditorProps {
  /** Persisted note to edit, or null for a new draft (saved once it holds something). */
  note: FieldNote | null;
  draftContext: FieldNoteDefaultContext | null;
  fallbackSemesterId: string;
  todayKey: string;
  semesters: Semester[];
  locations: PracticeLocation[];
  subjects: Subject[];
  onSave: (
    payload: FieldNotePayload & { id?: string; createdAt?: string },
    options?: { silent?: boolean },
  ) => Promise<FieldNote>;
  onCreated: (note: FieldNote) => void;
  onDelete: (noteId: string) => Promise<void>;
  onConvertToTopic?: (note: FieldNote) => void;
  onNewNote: () => void;
  /** Called on the first edit, so the screen can pin this note as the selection. */
  onEdit?: () => void;
}

const AUTOSAVE_DELAY_MS = 400;

function draftFromContext(
  context: FieldNoteDefaultContext | null,
  fallbackSemesterId: string,
  todayKey: string,
): FieldNoteDraft {
  return {
    title: context?.title ?? "",
    content: "",
    tagsRaw: "",
    locationId: context?.locationId ?? "",
    semesterId: context?.semesterId || fallbackSemesterId,
    subjectId: context?.subjectId ?? "",
    researchLater: false,
    practiceDate: context?.practiceDate ?? todayKey,
  };
}

const SELECT_CLASS =
  "px-sm py-xs bg-surface border border-outline rounded-md font-label text-label-sm text-on-surface-secondary focus:border-primary focus:outline-none";

export function PracticeNoteEditor({
  note,
  draftContext,
  fallbackSemesterId,
  todayKey,
  semesters,
  locations,
  subjects,
  onSave,
  onCreated,
  onDelete,
  onConvertToTopic,
  onNewNote,
  onEdit,
}: PracticeNoteEditorProps) {
  const [draft, setDraft] = useState<FieldNoteDraft>(() =>
    note ? draftFromNote(note) : draftFromContext(draftContext, fallbackSemesterId, todayKey),
  );
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const noteRef = useRef<FieldNote | null>(note);
  const draftRef = useRef(draft);
  const dirtyRef = useRef(false);
  const deletedRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const lastSavedRef = useRef<FieldNotePayload | null>(
    note ? buildNotePayload(draftFromNote(note), note.title, subjects) : null,
  );
  /** Draft as of the last save or adoption: the base for merging outside changes. */
  const savedDraftRef = useRef<FieldNoteDraft>(draft);
  const contentRef = useRef<HTMLTextAreaElement | null>(null);
  const titleRef = useRef<HTMLInputElement | null>(null);

  // Adopt outside changes to the same note (e.g. "Virar tema" clearing #pesquisar), ignoring
  // the echo of our own saves; fields the user is editing keep their typed value.
  useEffect(() => {
    if (!note || noteRef.current?.id !== note.id) return;
    noteRef.current = note;
    const echo = lastSavedRef.current;
    if (echo && isDraftUnchanged(note, echo)) return;
    const next = mergeExternalNoteChange(draftRef.current, savedDraftRef.current, note);
    draftRef.current = next;
    savedDraftRef.current = draftFromNote(note);
    lastSavedRef.current = buildNotePayload(savedDraftRef.current, note.title, subjects);
    setDraft(next);
  }, [note, subjects]);

  useEffect(() => {
    if (!note) titleRef.current?.focus();
    // Only on mount: a brand-new draft starts with the caret in the title.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runCommit = async (snapshot: FieldNoteDraft): Promise<void> => {
    if (deletedRef.current) return;
    const current = noteRef.current;
    const title = resolveCommitTitle(snapshot.title, snapshot.content, current, todayKey);
    const titleTooShort = snapshot.title.trim().length < 2;
    if (!title) {
      if (snapshot.title.trim().length === 1) setStatus("short_title");
      return;
    }
    const payload = buildNotePayload(snapshot, title, subjects);
    if (current && isDraftUnchanged(current, payload)) {
      if (draftRef.current === snapshot) dirtyRef.current = false;
      if (titleTooShort && snapshot.title.trim().length > 0) setStatus("short_title");
      return;
    }
    setStatus("saving");
    try {
      const saved = await onSave(
        current ? { ...payload, id: current.id, createdAt: current.createdAt } : payload,
        { silent: true },
      );
      noteRef.current = saved;
      lastSavedRef.current = payload;
      savedDraftRef.current = snapshot;
      if (draftRef.current === snapshot) dirtyRef.current = false;
      // A half-typed title keeps the saved one; say so instead of "Salvo".
      setStatus(titleTooShort && snapshot.title.trim().length > 0 ? "short_title" : "saved");
      if (!current) onCreated(saved);
    } catch {
      // Edits stay dirty: the next keystroke, blur or "Tentar de novo" retries.
      setStatus("error");
    }
  };

  /** Serialized so a draft is never created twice. */
  const commit = (snapshot: FieldNoteDraft): Promise<void> => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    queueRef.current = queueRef.current.then(() => runCommit(snapshot));
    return queueRef.current;
  };

  const commitRef = useRef(commit);
  commitRef.current = commit;

  useEffect(() => {
    // Save pending keystrokes when the app goes to background or the page closes.
    const flushPending = (): void => {
      if (dirtyRef.current) void commitRef.current(draftRef.current);
    };
    const onVisibility = (): void => {
      if (document.visibilityState === "hidden") flushPending();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flushPending);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flushPending);
      flushPending();
    };
  }, []);

  const update = (patch: Partial<FieldNoteDraft>, mode: "debounce" | "now" = "debounce"): void => {
    const next = { ...draftRef.current, ...patch };
    draftRef.current = next;
    if (!dirtyRef.current) onEdit?.();
    dirtyRef.current = true;
    setDraft(next);
    if (mode === "now") {
      void commit(next);
      return;
    }
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void commit(draftRef.current);
    }, AUTOSAVE_DELAY_MS);
  };

  const flushOnBlur = (): void => {
    if (dirtyRef.current) void commit(draftRef.current);
  };

  const persisted = noteRef.current;
  const semesterSubjects = subjects.filter((s) => s.semesterId === draft.semesterId);
  const researchPending = persisted ? isResearchPending(persisted) || draft.researchLater : false;

  return (
    <div className="flex-1 flex flex-col justify-between">
      <div className="flex flex-col gap-lg">
        <div className="flex items-center justify-between gap-md pb-md border-b border-outline">
          <div className="flex flex-wrap items-center gap-sm">
            {!persisted ? (
              <span className="inline-flex items-center px-sm py-xs rounded-full bg-practice-container text-on-practice-container font-label text-label-sm">
                Nova anotação
              </span>
            ) : null}
            <select
              aria-label="Local da anotação"
              value={draft.locationId}
              onChange={(e) => update({ locationId: e.target.value }, "now")}
              className={SELECT_CLASS}
            >
              <option value="">Sem local</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Disciplina da anotação"
              value={draft.subjectId}
              onChange={(e) => update({ subjectId: e.target.value }, "now")}
              className={SELECT_CLASS}
            >
              <option value="">Sem disciplina</option>
              {semesterSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Período da anotação"
              value={draft.semesterId}
              onChange={(e) => {
                const semesterId = e.target.value;
                const keepsSubject = subjects.some(
                  (s) => s.id === draftRef.current.subjectId && s.semesterId === semesterId,
                );
                update({ semesterId, subjectId: keepsSubject ? draftRef.current.subjectId : "" }, "now");
              }}
              className={SELECT_CLASS}
            >
              {semesters.map((sem) => (
                <option key={sem.id} value={sem.id}>
                  {sem.shortName}
                </option>
              ))}
            </select>
            <input
              type="date"
              aria-label="Dia da prática"
              title="Dia da prática"
              value={draft.practiceDate || (noteRef.current ? noteDayKey(noteRef.current) : "")}
              max={todayKey}
              onChange={(e) => update({ practiceDate: e.target.value }, "now")}
              className={SELECT_CLASS}
            />
          </div>

          <div className="flex items-center gap-sm shrink-0">
            {persisted ? (
              confirmDelete ? (
                <button
                  type="button"
                  onClick={async () => {
                    setConfirmDelete(false);
                    // Save the last keystrokes first so "Desfazer" restores the full text.
                    if (dirtyRef.current) await commit(draftRef.current);
                    deletedRef.current = true;
                    try {
                      await onDelete(persisted.id);
                    } catch {
                      deletedRef.current = false;
                      setStatus("delete_error");
                    }
                  }}
                  className="px-sm py-xs bg-error text-on-error rounded-md font-label text-label-sm"
                >
                  Confirmar exclusão
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  aria-label="Excluir anotação"
                  className="inline-flex items-center justify-center w-9 h-9 bg-surface-card text-on-surface-secondary border border-outline rounded-md hover:bg-error-container hover:text-error transition-colors duration-120 ease-out"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              )
            ) : null}
            <button
              type="button"
              onClick={onNewNote}
              className="inline-flex items-center gap-xs px-md py-sm bg-primary text-on-primary rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Plus className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Nova anotação</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-md max-w-prose">
          <input
            ref={titleRef}
            type="text"
            aria-label="Título da anotação clínica"
            value={draft.title}
            onChange={(e) => update({ title: e.target.value })}
            onBlur={flushOnBlur}
            placeholder="Título do caso ou conduta..."
            className="w-full border-0 bg-transparent p-0 font-headline text-headline-lg text-on-surface placeholder:text-on-surface-muted focus:ring-0 focus:outline-none"
          />

          <NoteTemplatePicker
            className="pb-sm"
            onPick={(template) => {
              const { content, caret } = insertNoteTemplate(draftRef.current.content, template);
              update({ content });
              focusTextareaAt(contentRef.current, caret);
            }}
          />
          <textarea
            ref={contentRef}
            aria-label="Conteúdo da anotação clínica"
            rows={14}
            value={draft.content}
            onChange={(e) => update({ content: e.target.value })}
            onBlur={flushOnBlur}
            placeholder="Descreva avaliação inicial, exames, conduta terapêutica e observações da preceptoria..."
            aria-describedby="inline-note-content-privacy"
            className="w-full border-0 bg-transparent p-0 font-body text-body-md text-on-surface-secondary leading-relaxed placeholder:text-on-surface-muted resize-y focus:ring-0 focus:outline-none"
          />
          <PatientPrivacyHint id="inline-note-content-privacy" className="pt-xs" />
        </div>
      </div>

      <footer className="pt-md border-t border-outline flex flex-wrap items-center justify-between gap-md">
        <div className="flex flex-wrap items-center gap-sm flex-1">
          <input
            type="text"
            aria-label="Tags separadas por vírgula"
            value={draft.tagsRaw}
            onChange={(e) => update({ tagsRaw: e.target.value })}
            onBlur={flushOnBlur}
            placeholder="tags: conduta, cirurgia..."
            className="px-sm py-xs bg-surface border border-outline rounded-full font-label text-label-sm text-on-surface-secondary focus:border-primary focus:outline-none"
          />

          <label className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-surface border border-outline cursor-pointer font-label text-label-sm text-on-surface-secondary">
            <input
              type="checkbox"
              checked={draft.researchLater}
              onChange={(e) => update({ researchLater: e.target.checked }, "now")}
              className="w-3.5 h-3.5 rounded-sm border-outline-dashed text-primary focus:ring-primary"
            />
            <span>Pesquisar depois</span>
          </label>

          {persisted && onConvertToTopic ? (
            <button
              type="button"
              onClick={async () => {
                if (dirtyRef.current) await commit(draftRef.current);
                const latest = noteRef.current;
                if (latest) onConvertToTopic(latest);
              }}
              className={`inline-flex items-center gap-xs px-sm py-xs min-h-[34px] rounded-full font-label text-label-sm transition-opacity hover:opacity-85 ${
                researchPending
                  ? "bg-primary-container text-primary"
                  : "border border-outline text-on-surface-secondary"
              }`}
            >
              <BookPlus className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Virar tema de estudo</span>
            </button>
          ) : null}
        </div>

        <span
          role="status"
          className={`inline-flex items-center gap-sm font-label text-label-sm ${
            status === "error" || status === "delete_error"
              ? "text-error"
              : status === "short_title"
                ? "text-warning"
                : "text-on-surface-secondary"
          }`}
        >
          {status === "saving"
            ? "Salvando…"
            : status === "saved"
              ? "Salvo"
              : status === "short_title"
                ? "Dê um título com 2+ caracteres"
                : status === "error"
                  ? "Não foi possível salvar."
                  : status === "delete_error"
                    ? "Não foi possível excluir."
                    : ""}
          {status === "error" ? (
            <button
              type="button"
              onClick={() => void commit(draftRef.current)}
              className="font-label text-label-sm text-primary underline underline-offset-2"
            >
              Tentar de novo
            </button>
          ) : null}
        </span>
      </footer>
    </div>
  );
}
