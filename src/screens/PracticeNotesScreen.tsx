import { useCallback, useEffect, useRef, useState } from "react";
import { BookPlus, ChevronDown, Plus, ScanLine, Search, Trash2 } from "lucide-react";
import { m } from "motion/react";
import { SlidingPill } from "../components/MotionPrimitives";
import { PatientPrivacyHint } from "../components/PatientPrivacyHint";
import { focusTextareaAt, NoteTemplatePicker } from "../components/NoteTemplatePicker";
import { insertNoteTemplate } from "../lib/noteTemplates";
import { useDismissable } from "../hooks/useDismissable";
import { formatShortPtDate, toDateKey } from "../lib/dateUtils";
import { formatErrorMessage } from "../lib/errorUtils";
import { EASE_CLINICAL } from "../lib/motion";
import type { FieldNote, PracticeLocation, Semester, Subject } from "../types/domain";

interface PracticeNotesScreenProps {
  notes: FieldNote[];
  semesters: Semester[];
  locations: PracticeLocation[];
  subjects?: Subject[];
  activeSemesterId: string;
  onOpenNoteModal: (note: FieldNote | null) => void;
  onSaveNote: (
    payload: Omit<FieldNote, "id" | "createdAt"> & { id?: string; createdAt?: string },
    options?: { silent?: boolean },
  ) => Promise<FieldNote>;
  onDeleteNote: (noteId: string) => Promise<void>;
  /** Select this note (e.g. after it was restored by "Desfazer"). `nonce` re-triggers the same id. */
  focusNoteRequest?: { noteId: string; nonce: number } | null;
  onConvertNoteToTopic?: (note: FieldNote) => void;
  onCreateSemester?: () => void;
  onStartImport?: () => void;
}

interface InlineNoteDraft {
  title: string;
  content: string;
  tagsRaw: string;
  locationId: string;
  semesterId: string;
  researchLater: boolean;
}

function formatNoteShortDate(isoOrDateKey: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDateKey)) {
    return formatShortPtDate(isoOrDateKey);
  }
  const parsed = new Date(isoOrDateKey);
  if (Number.isNaN(parsed.getTime())) {
    return formatShortPtDate(isoOrDateKey.slice(0, 10));
  }
  return formatShortPtDate(toDateKey(parsed));
}

export function PracticeNotesScreen({
  notes,
  semesters,
  locations,
  subjects = [],
  activeSemesterId,
  onOpenNoteModal,
  onSaveNote,
  onDeleteNote,
  focusNoteRequest,
  onConvertNoteToTopic,
  onCreateSemester,
  onStartImport,
}: PracticeNotesScreenProps) {
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>("all");
  const [semesterMenuOpen, setSemesterMenuOpen] = useState(false);
  const closeSemesterMenu = useCallback(() => setSemesterMenuOpen(false), []);
  const semesterMenuRef = useDismissable<HTMLDivElement>(semesterMenuOpen, closeSemesterMenu);
  const [searchQuery, setSearchQuery] = useState("");
  const [locationFilter, setLocationFilter] = useState<string>("all");

  // Split View state (lg:)
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);

  // Apply a focus request once the note is back in `notes` (live query lags the restore).
  const handledFocusNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!focusNoteRequest || handledFocusNonceRef.current === focusNoteRequest.nonce) return;
    if (!notes.some((n) => n.id === focusNoteRequest.noteId)) return;
    handledFocusNonceRef.current = focusNoteRequest.nonce;
    setSelectedNoteId(focusNoteRequest.noteId);
  }, [focusNoteRequest, notes]);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftContent, setDraftContent] = useState("");
  const [draftTagsRaw, setDraftTagsRaw] = useState("");
  const [draftLocationId, setDraftLocationId] = useState<string>("");
  const [draftSemesterId, setDraftSemesterId] = useState<string>(activeSemesterId);
  const [draftResearchLater, setDraftResearchLater] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "short_title">("idle");
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const saveTimerRef = useRef<number | null>(null);
  const inlineContentRef = useRef<HTMLTextAreaElement | null>(null);
  const activeNoteIdRef = useRef<string | null>(null);
  const pendingNoteRef = useRef<FieldNote | null>(null);
  const pendingDraftRef = useRef<{
    note: FieldNote;
    draft: InlineNoteDraft;
  } | null>(null);
  const flushPendingRef = useRef<() => void>(() => {});

  const hasSemesters = semesters.length > 0;

  const semesterMap = new Map(semesters.map((s) => [s.id, s]));
  const locationMap = new Map(locations.map((l) => [l.id, l]));

  const currentPeriodLabel =
    selectedSemesterId === "all"
      ? "Períodos"
      : semesterMap.get(selectedSemesterId)?.shortName ?? "Períodos";

  const filteredNotes = notes
    .filter((note) => {
      if (selectedSemesterId !== "all" && note.semesterId !== selectedSemesterId) {
        return false;
      }

      if (locationFilter === "pesquisar") {
        if (!note.researchLater && !note.tags.includes("pesquisar")) return false;
      } else if (locationFilter.startsWith("loc:")) {
        const targetLocationId = locationFilter.slice(4);
        if (note.locationId !== targetLocationId) return false;
      }

      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      const locName = (note.locationId ? locationMap.get(note.locationId)?.name : "") ?? "";
      return (
        note.title.toLowerCase().includes(q) ||
        note.content.toLowerCase().includes(q) ||
        locName.toLowerCase().includes(q) ||
        note.tags.some((t) => t.toLowerCase().includes(q))
      );
    })
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const activeNote =
    filteredNotes.find((n) => n.id === selectedNoteId) ?? filteredNotes[0] ?? null;

  const activeNoteTagsKey = activeNote?.tags.join(", ") ?? "";

  useEffect(() => {
    if (!activeNote) {
      activeNoteIdRef.current = null;
      setSelectedNoteId(null);
      pendingNoteRef.current = null;
      return;
    }
    const idChanged = activeNote.id !== activeNoteIdRef.current;
    if (idChanged) {
      activeNoteIdRef.current = activeNote.id;
    }
    if (activeNote.id !== selectedNoteId) {
      setSelectedNoteId(activeNote.id);
    }

    if (idChanged || !pendingDraftRef.current) {
      setDraftTitle(activeNote.title);
      setDraftContent(activeNote.content);
      setDraftTagsRaw(activeNoteTagsKey);
      setDraftLocationId(activeNote.locationId ?? "");
      setDraftSemesterId(activeNote.semesterId);
      setDraftResearchLater(activeNote.researchLater);
      if (idChanged) {
        setConfirmDeleteId(null);
      }
      pendingNoteRef.current = activeNote;
    }
  }, [
    activeNote?.id,
    activeNote?.title,
    activeNote?.content,
    activeNoteTagsKey,
    activeNote?.locationId,
    activeNote?.semesterId,
    activeNote?.researchLater,
  ]);

  const clearPendingTimerAndDraft = (): void => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingDraftRef.current = null;
  };

  const flushPendingInlineSave = (): void => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (pendingDraftRef.current) {
      const { note: targetNote, draft: targetDraft } = pendingDraftRef.current;
      pendingDraftRef.current = null;
      void commitInlineSave(targetNote, targetDraft);
    }
  };

  flushPendingRef.current = flushPendingInlineSave;

  useEffect(() => {
    return () => {
      flushPendingRef.current();
    };
  }, []);

  const parseTags = (raw: string, research: boolean): string[] => {
    const tags = raw
      .split(",")
      .map((t) => t.trim().replace(/^#/, "").toLowerCase())
      .filter((t) => t.length > 0);
    if (research && !tags.includes("pesquisar")) {
      tags.push("pesquisar");
    }
    if (!research) {
      return tags.filter((t) => t !== "pesquisar");
    }
    return tags;
  };

  const commitInlineSave = async (
    targetNote: FieldNote,
    next: InlineNoteDraft,
  ): Promise<void> => {
    clearPendingTimerAndDraft();
    const cleanTitle = next.title.trim();
    if (cleanTitle.length < 2) {
      setSaveStatus("short_title");
      return;
    }
    const nextTags = parseTags(next.tagsRaw, next.researchLater);
    const nextLocationId = next.locationId || null;
    const nextSemesterId = next.semesterId || targetNote.semesterId;
    const nextSubjectId =
      nextSemesterId !== targetNote.semesterId &&
      targetNote.subjectId &&
      !subjects.some((s) => s.id === targetNote.subjectId && s.semesterId === nextSemesterId)
        ? null
        : targetNote.subjectId;
    const isUnchanged =
      cleanTitle === targetNote.title &&
      next.content === targetNote.content &&
      nextLocationId === targetNote.locationId &&
      nextSemesterId === targetNote.semesterId &&
      nextSubjectId === targetNote.subjectId &&
      next.researchLater === targetNote.researchLater &&
      nextTags.length === targetNote.tags.length &&
      nextTags.every((t, i) => t === targetNote.tags[i]);
    if (isUnchanged) {
      return;
    }

    setSaveStatus("saving");
    try {
      await onSaveNote(
        {
          id: targetNote.id,
          createdAt: targetNote.createdAt,
          semesterId: nextSemesterId,
          subjectId: nextSubjectId,
          locationId: nextLocationId,
          title: cleanTitle,
          content: next.content,
          tags: nextTags,
          researchLater: next.researchLater,
        },
        { silent: true },
      );
      setSaveStatus("saved");
    } catch {
      setSaveStatus("idle");
    }
  };

  const scheduleInlineSave = (next: InlineNoteDraft): void => {
    const note = pendingNoteRef.current;
    if (!note) return;
    pendingDraftRef.current = { note, draft: next };
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      const pending = pendingDraftRef.current;
      pendingDraftRef.current = null;
      if (pending) {
        void commitInlineSave(pending.note, pending.draft);
      } else {
        void commitInlineSave(note, next);
      }
    }, 400);
  };

  const handleCreateInlineNote = async (): Promise<void> => {
    flushPendingInlineSave();
    setActionError(null);
    const targetSem =
      selectedSemesterId !== "all"
        ? selectedSemesterId
        : activeSemesterId || semesters[0]?.id || "";
    if (!targetSem) {
      setActionError("Crie um período acadêmico antes de adicionar anotações.");
      return;
    }

    const defaultLoc = locationFilter.startsWith("loc:")
      ? locationFilter.slice(4)
      : locations[0]?.id ?? null;

    try {
      const created = await onSaveNote({
        semesterId: targetSem,
        subjectId: null,
        locationId: defaultLoc,
        title: "Nova anotação clínica",
        content: "",
        tags: ["conduta"],
        researchLater: false,
      });
      setSelectedNoteId(created.id);
      setSaveStatus("saved");
    } catch (err) {
      setActionError(formatErrorMessage(err, "Erro ao criar anotação clínica."));
    }
  };

  const pillFilters: Array<{ id: string; label: string }> = [
    { id: "all", label: "Todos" },
    ...locations.map((l) => ({ id: `loc:${l.id}`, label: l.name })),
    { id: "pesquisar", label: "#pesquisar" },
  ];

  const activeLocation = activeNote?.locationId
    ? locationMap.get(activeNote.locationId)
    : undefined;
  const activeSemester = activeNote ? semesterMap.get(activeNote.semesterId) : undefined;

  return (
    <div className="flex flex-col min-h-screen relative lg:grid lg:grid-cols-[38fr_62fr] lg:h-screen lg:overflow-hidden">
      {/* Coluna Esquerda (Mobile: tela cheia | lg: 38% Lista e Filtros) */}
      <div className="flex flex-col min-h-screen lg:min-h-0 lg:h-full lg:overflow-y-auto lg:bg-surface lg:border-r lg:border-outline">
        <header className="px-page-margin pt-xl pb-md lg:px-lg lg:pt-lg lg:pb-md flex flex-wrap items-center justify-between gap-sm relative">
          <h1 className="font-headline text-headline-lg text-on-surface">Caderno de Prática</h1>

          <div ref={semesterMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setSemesterMenuOpen((o) => !o)}
              aria-label="Filtrar por período"
              aria-expanded={semesterMenuOpen}
              className="shrink-0 inline-flex items-center gap-xs px-md py-2 min-h-[40px] lg:min-h-0 lg:py-xs rounded-full bg-surface-card border border-outline shadow-[0_1px_2px_rgba(15,23,42,0.04)] text-on-surface-secondary font-label text-label-sm transition-colors duration-120 ease-out hover:bg-surface-subtle hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="truncate max-w-[140px]">{currentPeriodLabel}</span>
              <ChevronDown className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            </button>

            {semesterMenuOpen ? (
              <div
                role="menu"
                className="absolute right-0 top-9 z-30 w-56 bg-surface-card border border-outline rounded-lg shadow-[0_8px_24px_rgba(15,23,42,0.12)] py-xs"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    flushPendingInlineSave();
                    setSelectedSemesterId("all");
                    setSemesterMenuOpen(false);
                  }}
                  className={`w-full text-left px-md py-sm font-body text-body-md hover:bg-surface-subtle ${
                    selectedSemesterId === "all" ? "text-primary font-medium" : "text-on-surface"
                  }`}
                >
                  Todos os períodos
                </button>
                {semesters.map((sem) => (
                  <button
                    key={sem.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      flushPendingInlineSave();
                      setSelectedSemesterId(sem.id);
                      setSemesterMenuOpen(false);
                    }}
                    className={`w-full text-left px-md py-sm font-body text-body-md hover:bg-surface-subtle ${
                      selectedSemesterId === sem.id
                        ? "text-primary font-medium"
                        : "text-on-surface"
                    }`}
                  >
                    {sem.name}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </header>

        <main className="flex-1 px-page-margin pb-[calc(9.5rem+env(safe-area-inset-bottom,0px))] lg:px-lg lg:pb-lg flex flex-col gap-md">
          {actionError ? (
            <p role="alert" className="px-md py-sm rounded-md bg-error-container text-error font-body text-body-md">
              {actionError}
            </p>
          ) : null}

          {!hasSemesters ? (
            <section
              aria-label="Nenhum período cadastrado"
              className="bg-surface-card border border-outline rounded-lg p-page-margin flex flex-col gap-md"
            >
              <div className="flex flex-col gap-xs">
                <h2 className="font-title text-title-md text-on-surface">
                  Nenhum período cadastrado ainda
                </h2>
                <p className="font-body text-body-md text-on-surface-secondary">
                  Crie um período acadêmico ou importe sua grade para registrar suas anotações e
                  condutas clínicas.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-sm">
                {onStartImport ? (
                  <button
                    type="button"
                    onClick={onStartImport}
                    className="inline-flex items-center gap-xs px-md py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90"
                  >
                    <ScanLine className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Importar grade</span>
                  </button>
                ) : null}
                {onCreateSemester ? (
                  <button
                    type="button"
                    onClick={onCreateSemester}
                    className="inline-flex items-center gap-xs px-md py-sm min-h-[40px] bg-surface-card text-on-surface border border-outline rounded-md font-label text-body-medium hover:bg-surface-subtle"
                  >
                    <Plus className="w-4 h-4 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
                    <span>Criar período</span>
                  </button>
                ) : null}
              </div>
            </section>
          ) : (
            <>
          {/* Barra de Busca */}
          <div className="relative">
            <label htmlFor="search-notes" className="sr-only">
              Buscar caso, conduta ou local
            </label>
            <div className="bg-surface-card border border-outline rounded-md shadow-[0_1px_2px_rgba(15,23,42,0.04)] px-md py-sm flex items-center gap-sm focus-within:border-primary">
              <Search
                className="w-4 h-4 text-on-surface-secondary shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <input
                id="search-notes"
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  flushPendingInlineSave();
                  setSearchQuery(e.target.value);
                }}
                placeholder="Buscar caso, conduta ou local..."
                className="w-full border-0 bg-transparent p-0 font-body text-body-md text-on-surface placeholder:text-on-surface-muted focus:ring-0 focus:outline-none"
              />
            </div>
          </div>

          {/* Filtros em Pílulas */}
          <div
            role="tablist"
            aria-label="Filtrar por local de prática"
            className="flex items-center gap-sm overflow-x-auto pb-xs -mx-page-margin px-page-margin no-scrollbar lg:flex-wrap lg:overflow-visible lg:mx-0 lg:px-0 lg:pb-0 lg:gap-xs"
          >
            {pillFilters.map((filter) => {
              const active = locationFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    flushPendingInlineSave();
                    setLocationFilter(filter.id);
                  }}
                  className={`relative shrink-0 px-md lg:px-sm py-2 lg:py-xs min-h-[40px] lg:min-h-0 inline-flex items-center rounded-full font-label text-label-sm transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                    active
                      ? "z-10 border border-transparent text-on-primary"
                      : "bg-surface-card border border-outline text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface"
                  }`}
                >
                  {active ? (
                    <SlidingPill
                      layoutId="practice-filter-pill"
                      className="-inset-px rounded-full bg-primary"
                    />
                  ) : null}
                  <span className="relative">{filter.label}</span>
                </button>
              );
            })}
          </div>

          {/* Feed de Anotações Clínicas */}
          <section aria-label="Anotações clínicas" className="flex flex-col gap-md lg:gap-sm">
            {filteredNotes.length === 0 ? (
              <article className="bg-surface-card border border-outline rounded-lg p-page-margin flex flex-col gap-sm">
                <p className="font-body text-body-md text-on-surface-secondary">
                  Nenhuma anotação encontrada com os filtros atuais.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (window.matchMedia("(min-width: 1024px)").matches) {
                      void handleCreateInlineNote();
                    } else {
                      onOpenNoteModal(null);
                    }
                  }}
                  className="self-start font-label text-label-md text-primary"
                >
                  Registrar primeira anotação
                </button>
              </article>
            ) : (
              filteredNotes.map((note) => {
                const loc = note.locationId ? locationMap.get(note.locationId) : undefined;
                const sem = semesterMap.get(note.semesterId);
                const isSelected = activeNote?.id === note.id;

                return (
                  <button
                    key={note.id}
                    type="button"
                      onClick={() => {
                      if (window.matchMedia("(min-width: 1024px)").matches) {
                        flushPendingInlineSave();
                        setSelectedNoteId(note.id);
                      } else {
                        onOpenNoteModal(note);
                      }
                    }}
                    className={`relative w-full text-left rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-page-margin lg:p-md flex flex-col gap-sm lg:gap-xs transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      isSelected
                        ? "bg-surface-card border border-outline lg:bg-primary-container lg:border-primary/40"
                        : "bg-surface-card border border-outline hover:bg-surface-subtle"
                    }`}
                  >
                    {isSelected ? (
                      <SlidingPill
                        layoutId="practice-active-note"
                        className="hidden lg:block left-0 top-md bottom-md w-1 rounded-r-full bg-primary"
                      />
                    ) : null}
                    <div className="w-full flex items-center justify-between gap-sm min-w-0">
                      <span
                        role="status"
                        className="inline-flex items-center max-w-[180px] truncate px-sm py-xs lg:px-0 lg:py-0 rounded-full bg-practice-container lg:bg-transparent text-on-practice-container font-label text-label-sm"
                      >
                        {loc?.name ?? "Prática Geral"}
                      </span>
                      <span className="shrink-0 font-label text-label-sm text-on-surface-secondary tabular-nums">
                        {formatNoteShortDate(note.createdAt)} • {sem?.code ?? "P"}
                      </span>
                    </div>

                    <h2 className="font-title text-title-md text-on-surface line-clamp-2 break-words">
                      {note.title}
                    </h2>

                    {note.content ? (
                      <p className="font-body text-body-md text-on-surface-secondary line-clamp-2 text-pretty">
                        {note.content}
                      </p>
                    ) : null}

                    {note.tags.length > 0 ? (
                      <div className="lg:hidden flex flex-wrap items-center gap-sm pt-xs">
                        {note.tags.map((tag) => (
                          <span
                            key={tag}
                            className={`font-label text-label-sm ${
                              tag === "pesquisar" ? "text-warning" : "text-on-surface-secondary"
                            }`}
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </button>
                );
              })
            )}
          </section>
            </>
          )}
        </main>
      </div>

      {/* Coluna Direita (62% no lg:): Editor / Leitura Inline */}
      <section
        aria-label="Editor da anotação clínica"
        className="hidden lg:flex lg:flex-col lg:justify-between lg:h-full lg:overflow-y-auto bg-surface-card p-xl"
      >
        {activeNote ? (
          <m.div
            key={activeNote.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.15, ease: EASE_CLINICAL }}
            className="flex-1 flex flex-col justify-between"
          >
            <div className="flex flex-col gap-lg">
              {/* Topo do Editor */}
              <div className="flex items-center justify-between gap-md pb-md border-b border-outline">
                <div className="flex flex-wrap items-center gap-sm">
                  <span className="inline-flex items-center px-sm py-xs rounded-full bg-practice-container text-on-practice-container font-label text-label-sm tabular-nums">
                    {activeLocation?.name ?? "Prática Geral"} •{" "}
                    {formatNoteShortDate(activeNote.createdAt)} •{" "}
                    {activeSemester?.code ?? "P"}
                  </span>

                  <select
                    aria-label="Alterar local da anotação"
                    value={draftLocationId}
                    onChange={(e) => {
                      const nextLoc = e.target.value;
                      setDraftLocationId(nextLoc);
                      void commitInlineSave(activeNote, {
                        title: draftTitle,
                        content: draftContent,
                        tagsRaw: draftTagsRaw,
                        locationId: nextLoc,
                        semesterId: draftSemesterId,
                        researchLater: draftResearchLater,
                      });
                    }}
                    className="px-sm py-xs bg-surface border border-outline rounded-md font-label text-label-sm text-on-surface-secondary focus:border-primary focus:outline-none"
                  >
                    <option value="">Sem local</option>
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Alterar período da anotação"
                    value={draftSemesterId}
                    onChange={(e) => {
                      const nextSem = e.target.value;
                      setDraftSemesterId(nextSem);
                      void commitInlineSave(activeNote, {
                        title: draftTitle,
                        content: draftContent,
                        tagsRaw: draftTagsRaw,
                        locationId: draftLocationId,
                        semesterId: nextSem,
                        researchLater: draftResearchLater,
                      });
                    }}
                    className="px-sm py-xs bg-surface border border-outline rounded-md font-label text-label-sm text-on-surface-secondary focus:border-primary focus:outline-none"
                  >
                    {semesters.map((sem) => (
                      <option key={sem.id} value={sem.id}>
                        {sem.shortName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-sm shrink-0">
                  {confirmDeleteId === activeNote.id ? (
                    <button
                      type="button"
                      onClick={async () => {
                        const noteId = activeNote.id;
                        setConfirmDeleteId(null);
                        // Save the last keystrokes first so "Desfazer" restores the full text.
                        const pending = pendingDraftRef.current;
                        clearPendingTimerAndDraft();
                        if (pending && pending.note.id === noteId) {
                          await commitInlineSave(pending.note, pending.draft);
                        }
                        void onDeleteNote(noteId);
                      }}
                      className="px-sm py-xs bg-error text-on-error rounded-md font-label text-label-sm"
                    >
                      Confirmar exclusão
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(activeNote.id)}
                      aria-label="Excluir anotação"
                      className="inline-flex items-center justify-center w-9 h-9 bg-surface-card text-on-surface-secondary border border-outline rounded-md hover:bg-error-container hover:text-error transition-colors duration-120 ease-out"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCreateInlineNote()}
                    className="inline-flex items-center gap-xs px-md py-sm bg-primary text-on-primary rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <Plus className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Nova anotação</span>
                  </button>
                </div>
              </div>

              {/* Título & Corpo Editáveis */}
              <div className="flex flex-col gap-md max-w-prose">
                <input
                  type="text"
                  aria-label="Título da anotação clínica"
                  value={draftTitle}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setDraftTitle(nextTitle);
                    scheduleInlineSave({
                      title: nextTitle,
                      content: draftContent,
                      tagsRaw: draftTagsRaw,
                      locationId: draftLocationId,
                      semesterId: draftSemesterId,
                      researchLater: draftResearchLater,
                    });
                  }}
                  onBlur={() =>
                    void commitInlineSave(activeNote, {
                      title: draftTitle,
                      content: draftContent,
                      tagsRaw: draftTagsRaw,
                      locationId: draftLocationId,
                      semesterId: draftSemesterId,
                      researchLater: draftResearchLater,
                    })
                  }
                  placeholder="Título do caso ou conduta..."
                  className="w-full border-0 bg-transparent p-0 font-headline text-headline-lg text-on-surface placeholder:text-on-surface-muted focus:ring-0 focus:outline-none"
                />

                <NoteTemplatePicker
                  className="pb-sm"
                  onPick={(template) => {
                    const { content: nextContent, caret } = insertNoteTemplate(draftContent, template);
                    setDraftContent(nextContent);
                    focusTextareaAt(inlineContentRef.current, caret);
                    scheduleInlineSave({
                      title: draftTitle,
                      content: nextContent,
                      tagsRaw: draftTagsRaw,
                      locationId: draftLocationId,
                      semesterId: draftSemesterId,
                      researchLater: draftResearchLater,
                    });
                  }}
                />
                <textarea
                  ref={inlineContentRef}
                  aria-label="Conteúdo da anotação clínica"
                  rows={14}
                  value={draftContent}
                  onChange={(e) => {
                    const nextContent = e.target.value;
                    setDraftContent(nextContent);
                    scheduleInlineSave({
                      title: draftTitle,
                      content: nextContent,
                      tagsRaw: draftTagsRaw,
                      locationId: draftLocationId,
                      semesterId: draftSemesterId,
                      researchLater: draftResearchLater,
                    });
                  }}
                  onBlur={() =>
                    void commitInlineSave(activeNote, {
                      title: draftTitle,
                      content: draftContent,
                      tagsRaw: draftTagsRaw,
                      locationId: draftLocationId,
                      semesterId: draftSemesterId,
                      researchLater: draftResearchLater,
                    })
                  }
                  placeholder="Descreva avaliação inicial, exames, conduta terapêutica e observações da preceptoria..."
                  aria-describedby="inline-note-content-privacy"
                  className="w-full border-0 bg-transparent p-0 font-body text-body-md text-on-surface-secondary leading-relaxed placeholder:text-on-surface-muted resize-y focus:ring-0 focus:outline-none"
                />
                <PatientPrivacyHint id="inline-note-content-privacy" className="pt-xs" />
              </div>
            </div>

            {/* Rodapé do Editor: Tags & Status */}
            <footer className="pt-md border-t border-outline flex flex-wrap items-center justify-between gap-md">
              <div className="flex flex-wrap items-center gap-sm flex-1">
                <input
                  type="text"
                  aria-label="Tags separadas por vírgula"
                  value={draftTagsRaw}
                  onChange={(e) => {
                    const nextTags = e.target.value;
                    setDraftTagsRaw(nextTags);
                    scheduleInlineSave({
                      title: draftTitle,
                      content: draftContent,
                      tagsRaw: nextTags,
                      locationId: draftLocationId,
                      semesterId: draftSemesterId,
                      researchLater: draftResearchLater,
                    });
                  }}
                  onBlur={() =>
                    void commitInlineSave(activeNote, {
                      title: draftTitle,
                      content: draftContent,
                      tagsRaw: draftTagsRaw,
                      locationId: draftLocationId,
                      semesterId: draftSemesterId,
                      researchLater: draftResearchLater,
                    })
                  }
                  placeholder="conduta, cirurgia..."
                  className="px-sm py-xs bg-surface border border-outline rounded-full font-label text-label-sm text-on-surface-secondary focus:border-primary focus:outline-none"
                />

                <label className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-surface border border-outline cursor-pointer font-label text-label-sm text-on-surface-secondary">
                  <input
                    type="checkbox"
                    checked={draftResearchLater}
                    onChange={(e) => {
                      const nextResearch = e.target.checked;
                      setDraftResearchLater(nextResearch);
                      void commitInlineSave(activeNote, {
                        title: draftTitle,
                        content: draftContent,
                        tagsRaw: draftTagsRaw,
                        locationId: draftLocationId,
                        semesterId: draftSemesterId,
                        researchLater: nextResearch,
                      });
                    }}
                    className="w-3.5 h-3.5 rounded-sm border-outline-dashed text-primary focus:ring-primary"
                  />
                  <span>#pesquisar</span>
                </label>

                {onConvertNoteToTopic && (draftResearchLater || activeNote.tags.includes("pesquisar")) ? (
                  <button
                    type="button"
                    onClick={() => {
                      flushPendingInlineSave();
                      onConvertNoteToTopic({
                        ...activeNote,
                        title: draftTitle.trim() || activeNote.title,
                        content: draftContent,
                        semesterId: draftSemesterId || activeNote.semesterId,
                        locationId: draftLocationId || null,
                        researchLater: draftResearchLater,
                        tags: parseTags(draftTagsRaw, draftResearchLater),
                      });
                    }}
                    className="inline-flex items-center gap-xs px-sm py-xs min-h-[34px] rounded-full bg-primary-container text-primary font-label text-label-sm hover:opacity-85 transition-opacity"
                  >
                    <BookPlus className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Virar tema de estudo</span>
                  </button>
                ) : null}
              </div>

              <span
                className={`font-label text-label-sm ${
                  saveStatus === "short_title" ? "text-warning" : "text-on-surface-secondary"
                }`}
              >
                {saveStatus === "saving"
                  ? "Salvando..."
                  : saveStatus === "saved"
                    ? "Salvo automaticamente"
                    : saveStatus === "short_title"
                      ? "Título precisa ter ao menos 2 caracteres"
                      : "Edição automática ativada"}
              </span>
            </footer>
          </m.div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center gap-md text-center">
            <p className="font-body text-body-md text-on-surface-secondary">
              {hasSemesters
                ? "Selecione uma anotação à esquerda ou crie um novo registro clínico."
                : "Cadastre um período acadêmico para começar seu caderno clínico."}
            </p>
            {hasSemesters ? (
              <button
                type="button"
                onClick={() => void handleCreateInlineNote()}
                className="inline-flex items-center gap-xs px-md py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90"
              >
                <Plus className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Nova anotação</span>
              </button>
            ) : null}
          </div>
        )}
      </section>

      {/* FAB Mobile (< lg) */}
      {hasSemesters ? (
        <div className="lg:hidden fixed bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 w-full max-w-[560px] px-page-margin flex justify-end pointer-events-none z-40">
          <button
            type="button"
            onClick={() => onOpenNoteModal(null)}
            aria-label="Nova anotação rápida"
            className="pointer-events-auto w-12 h-12 rounded-full bg-primary text-on-primary shadow-[0_4px_12px_rgba(15,23,42,0.16)] flex items-center justify-center transition-opacity duration-120 ease-out hover:opacity-90 active:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Plus className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
