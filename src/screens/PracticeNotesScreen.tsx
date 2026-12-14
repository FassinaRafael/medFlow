import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Plus, ScanLine, Search } from "lucide-react";
import { m } from "motion/react";
import { SlidingPill } from "../components/MotionPrimitives";
import type { FieldNoteDefaultContext } from "../components/FieldNoteModal";
import { PracticeNoteCard } from "../components/practice/PracticeNoteCard";
import { PracticeNoteEditor } from "../components/practice/PracticeNoteEditor";
import { PracticeSessionCard } from "../components/practice/PracticeSessionCard";
import { QuickCaptureBar } from "../components/practice/QuickCaptureBar";
import { SearchHint } from "../components/SearchHint";
import { useDismissable } from "../hooks/useDismissable";
import { toDateKey } from "../lib/dateUtils";
import type { FieldNotePayload } from "../lib/fieldNoteDraft";
import { EASE_CLINICAL } from "../lib/motion";
import {
  computePracticeTabCounts,
  filterPracticeNotes,
  groupNotesByPracticeDay,
  resolveActiveNote,
  selectFeaturedPractice,
  type PracticeQueueTab,
} from "../lib/practiceTabEngine";
import type {
  ChecklistState,
  ClassSession,
  FieldNote,
  PracticeLocation,
  Semester,
  Subject,
  WeekParity,
} from "../types/domain";

interface PracticeNotesScreenProps {
  notes: FieldNote[];
  semesters: Semester[];
  locations: PracticeLocation[];
  subjects?: Subject[];
  activeSemesterId: string;
  onOpenNoteModal: (note: FieldNote | null) => void;
  onSaveNote: (
    payload: FieldNotePayload & { id?: string; createdAt?: string },
    options?: { silent?: boolean },
  ) => Promise<FieldNote>;
  onDeleteNote: (noteId: string) => Promise<void>;
  /** Select this note (e.g. after it was restored by "Desfazer"). `nonce` re-triggers the same id. */
  focusNoteRequest?: { noteId: string; nonce: number } | null;
  onConvertNoteToTopic?: (note: FieldNote) => void;
  onCreateSemester?: () => void;
  onStartImport?: () => void;
  /** Classes of the current semester, for the practice card. */
  classes?: ClassSession[];
  checklistStates?: ChecklistState[];
  now?: Date;
  weekParity?: WeekParity;
  isReadOnly?: boolean;
  onToggleChecklistItem?: (classId: string, dateKey: string, item: string) => void;
  /** Mobile: open the note modal prefilled with the class context. */
  onCreateNoteForClass?: (cls: ClassSession, dateKey: string) => void;
  /** Today's practice ended and wasn't registered yet. */
  debriefPending?: boolean;
  onStartDebrief?: () => void;
  onDismissDebrief?: () => void;
  onQuickCapture?: (text: string, isDoubt: boolean) => Promise<boolean>;
  /** Nonce from the "Nota rápida" shortcut: focuses the quick capture field. */
  quickCaptureFocus?: number;
  onOpenSearch?: () => void;
}

/** What the desktop editor pane shows. `key` only changes when the user moves to another note. */
interface EditorSelection {
  key: string;
  noteId: string | null;
  draft: FieldNoteDefaultContext | null;
}

const isDesktop = (): boolean => window.matchMedia("(min-width: 1024px)").matches;

const PILL_BASE =
  "relative shrink-0 px-md lg:px-sm py-2 lg:py-xs min-h-[40px] lg:min-h-0 inline-flex items-center rounded-full font-label text-label-sm transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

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
  classes = [],
  checklistStates = [],
  now = new Date(),
  weekParity = "week_a",
  isReadOnly = false,
  onToggleChecklistItem,
  onCreateNoteForClass,
  debriefPending = false,
  onStartDebrief,
  onDismissDebrief,
  onQuickCapture,
  quickCaptureFocus,
  onOpenSearch,
}: PracticeNotesScreenProps) {
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>(() =>
    semesters.some((s) => s.id === activeSemesterId) ? activeSemesterId : "all",
  );
  // Follow the active semester (it may load after mount) until the user picks one.
  const semesterPickedRef = useRef(false);
  useEffect(() => {
    if (semesterPickedRef.current) return;
    if (semesters.some((s) => s.id === activeSemesterId)) setSelectedSemesterId(activeSemesterId);
  }, [activeSemesterId, semesters]);
  const [semesterMenuOpen, setSemesterMenuOpen] = useState(false);
  const closeSemesterMenu = useCallback(() => setSemesterMenuOpen(false), []);
  const semesterMenuRef = useDismissable<HTMLDivElement>(semesterMenuOpen, closeSemesterMenu);
  const [searchQuery, setSearchQuery] = useState("");
  const [locationFilter, setLocationFilter] = useState<string>("all");
  const [queueTab, setQueueTab] = useState<PracticeQueueTab>("all");
  const [actionError, setActionError] = useState<string | null>(null);
  const [selection, setSelection] = useState<EditorSelection>({ key: "none", noteId: null, draft: null });
  // A note just created from a draft, until the live query includes it.
  const [recentlyCreated, setRecentlyCreated] = useState<FieldNote | null>(null);
  const draftCounterRef = useRef(0);

  const handledFocusNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!focusNoteRequest || handledFocusNonceRef.current === focusNoteRequest.nonce) return;
    if (!notes.some((n) => n.id === focusNoteRequest.noteId)) return;
    handledFocusNonceRef.current = focusNoteRequest.nonce;
    setSelection({ key: focusNoteRequest.noteId, noteId: focusNoteRequest.noteId, draft: null });
  }, [focusNoteRequest, notes]);

  const hasSemesters = semesters.length > 0;
  const semesterMap = new Map(semesters.map((s) => [s.id, s]));
  const locationNames = new Map(locations.map((l) => [l.id, l.name]));
  const subjectNames = new Map(subjects.map((s) => [s.id, s.name]));

  const currentPeriodLabel =
    selectedSemesterId === "all"
      ? "Todos os períodos"
      : semesterMap.get(selectedSemesterId)?.shortName ?? "Períodos";

  const tabCounts = computePracticeTabCounts(notes, selectedSemesterId);
  const filteredNotes = filterPracticeNotes(
    notes,
    { semesterId: selectedSemesterId, locationId: locationFilter, query: searchQuery, tab: queueTab },
    locationNames,
  );
  const hasFilters = locationFilter !== "all" || searchQuery.trim().length > 0 || queueTab !== "all";
  const dayGroups = groupNotesByPracticeDay(filteredNotes, locationNames);

  const queueTabs: Array<{
    id: PracticeQueueTab;
    label: string;
    count: number;
    tone?: "warning" | "primary";
  }> = [
    { id: "all", label: "Todas", count: tabCounts.all },
    { id: "research", label: "A pesquisar", count: tabCounts.research, tone: "warning" },
    ...(tabCounts.toComplete > 0 || queueTab === "to_complete"
      ? [{ id: "to_complete" as const, label: "Para completar", count: tabCounts.toComplete, tone: "primary" as const }]
      : []),
  ];

  const featured = selectFeaturedPractice(classes, now, weekParity);
  const featuredLocation = featured?.classSession.locationId
    ? locations.find((l) => l.id === featured.classSession.locationId)
    : undefined;
  const featuredChecked = featured
    ? (checklistStates.find(
        (c) => c.classId === featured.classSession.id && c.dateKey === featured.dateKey,
      )?.checkedItems ?? [])
    : [];

  // Forget the just-created note once the live query has it, so a later delete falls back.
  useEffect(() => {
    if (recentlyCreated && notes.some((n) => n.id === recentlyCreated.id)) setRecentlyCreated(null);
  }, [notes, recentlyCreated]);

  const { note: activeNote, explicit } = resolveActiveNote({
    noteId: selection.noteId,
    isDraft: selection.draft !== null,
    notes,
    filteredNotes,
    recentlyCreated,
  });
  const editorKey = selection.draft || explicit ? selection.key : (activeNote?.id ?? "none");

  const selectNote = (note: FieldNote): void => {
    if (isDesktop()) {
      setSelection({ key: note.id, noteId: note.id, draft: null });
    } else {
      onOpenNoteModal(note);
    }
  };

  const startNote = (context?: FieldNoteDefaultContext): void => {
    setActionError(null);
    if (!isDesktop()) {
      onOpenNoteModal(null);
      return;
    }
    const semesterId =
      context?.semesterId ??
      (selectedSemesterId !== "all" ? selectedSemesterId : activeSemesterId || semesters[0]?.id || "");
    if (!semesterId) {
      setActionError("Crie um período acadêmico antes de adicionar anotações.");
      return;
    }
    draftCounterRef.current += 1;
    setSelection({
      key: `draft-${draftCounterRef.current}`,
      noteId: null,
      draft: {
        locationId: locationFilter !== "all" ? locationFilter : null,
        ...context,
        semesterId,
      },
    });
  };

  const clearFilters = (): void => {
    setLocationFilter("all");
    setSearchQuery("");
    setQueueTab("all");
  };

  const locationPills: Array<{ id: string; label: string }> = [
    { id: "all", label: "Todos os locais" },
    ...locations.map((l) => ({ id: l.id, label: l.name })),
  ];

  return (
    <div className="flex flex-col min-h-screen relative lg:grid lg:grid-cols-[38fr_62fr] lg:h-screen lg:overflow-hidden">
      <div className="flex flex-col min-h-screen lg:min-h-0 lg:h-full lg:overflow-y-auto lg:bg-surface lg:border-r lg:border-outline">
        <header className="px-page-margin pt-xl pb-md lg:px-lg lg:pt-lg lg:pb-md flex flex-wrap items-center justify-between gap-sm relative">
          <h1 className="font-headline text-headline-lg text-on-surface">Prática</h1>

          <div className="flex items-center gap-xs">
            {onOpenSearch ? (
              <button
                type="button"
                onClick={onOpenSearch}
                aria-label="Buscar no MedFlow"
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface-card border border-outline shadow-[0_1px_2px_rgba(15,23,42,0.04)] text-on-surface-secondary transition-colors duration-120 ease-out hover:bg-surface-subtle hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Search className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            ) : null}

          <div ref={semesterMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setSemesterMenuOpen((o) => !o)}
              aria-label={`Período: ${currentPeriodLabel}`}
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
                {[{ id: "all", name: "Todos os períodos" }, ...semesters].map((sem) => (
                  <button
                    key={sem.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selectedSemesterId === sem.id}
                    onClick={() => {
                      semesterPickedRef.current = true;
                      setSelectedSemesterId(sem.id);
                      setSemesterMenuOpen(false);
                    }}
                    className={`w-full text-left px-md py-sm font-body text-body-md hover:bg-surface-subtle ${
                      selectedSemesterId === sem.id ? "text-primary font-medium" : "text-on-surface"
                    }`}
                  >
                    {sem.name}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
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
                <h2 className="font-title text-title-md text-on-surface">Nenhum período cadastrado ainda</h2>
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
              {onQuickCapture ? (
                <div className="lg:hidden">
                  <QuickCaptureBar onCapture={onQuickCapture} focusRequest={quickCaptureFocus} />
                </div>
              ) : null}

              {onOpenSearch ? <SearchHint itemCount={notes.length} /> : null}

              {featured ? (
                <PracticeSessionCard
                  featured={featured}
                  subject={subjects.find((s) => s.id === featured.classSession.subjectId)}
                  location={featuredLocation}
                  checkedItems={featuredChecked}
                  now={now}
                  isReadOnly={isReadOnly}
                  onToggleItem={(item) =>
                    onToggleChecklistItem?.(featured.classSession.id, featured.dateKey, item)
                  }
                  onAnnotate={() => {
                    const cls = featured.classSession;
                    if (!isDesktop() && onCreateNoteForClass) {
                      onCreateNoteForClass(cls, featured.dateKey);
                      return;
                    }
                    startNote({
                      semesterId: cls.semesterId,
                      subjectId: cls.subjectId,
                      locationId: cls.locationId,
                      practiceDate: featured.dateKey,
                    });
                  }}
                  debriefPending={debriefPending}
                  onDebrief={onStartDebrief}
                  onDismissDebrief={onDismissDebrief}
                />
              ) : null}

              <div
                role="tablist"
                aria-label="Filtrar anotações por fila"
                className="flex items-center gap-xs p-xs bg-surface-subtle border border-outline rounded-md"
              >
                {queueTabs.map((tab) => {
                  const selected = queueTab === tab.id;
                  const showCount = tab.id === "all" ? tab.count > 0 : tab.count > 0;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setQueueTab(tab.id)}
                      className={`relative isolate flex-1 min-w-0 inline-flex items-center justify-center gap-xs px-sm py-1.5 min-h-[36px] rounded-sm font-label text-label-sm transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                        selected
                          ? "text-on-surface"
                          : "text-on-surface-secondary hover:text-on-surface"
                      }`}
                    >
                      {selected ? (
                        <SlidingPill
                          layoutId="practice-queue-tab"
                          className="inset-0 -z-10 rounded-sm bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                        />
                      ) : null}
                      <span className="truncate">{tab.label}</span>
                      {showCount ? (
                        <span
                          className={`tabular-nums ${
                            tab.tone === "warning"
                              ? "text-warning"
                              : tab.tone === "primary"
                                ? "text-primary"
                                : "text-on-surface-muted"
                          }`}
                        >
                          {tab.count}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-xs">
                <div className="flex-1 min-w-0 bg-surface-card border border-outline rounded-md shadow-[0_1px_2px_rgba(15,23,42,0.04)] px-md py-sm flex items-center gap-sm focus-within:border-primary">
                  <Search className="w-4 h-4 text-on-surface-secondary shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <label htmlFor="search-notes" className="sr-only">
                    Buscar caso, conduta ou local
                  </label>
                  <input
                    id="search-notes"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar caso, conduta ou local..."
                    className="w-full border-0 bg-transparent p-0 font-body text-body-md text-on-surface placeholder:text-on-surface-muted focus:ring-0 focus:outline-none"
                  />
                </div>

                {locations.length > 0 ? (
                  <select
                    aria-label="Filtrar por local de prática"
                    value={locationFilter}
                    onChange={(e) => setLocationFilter(e.target.value)}
                    className="hidden lg:block shrink-0 max-w-[140px] bg-surface-card border border-outline rounded-md shadow-[0_1px_2px_rgba(15,23,42,0.04)] px-sm py-sm font-label text-label-sm text-on-surface-secondary focus:border-primary focus:outline-none"
                  >
                    {locationPills.map((pill) => (
                      <option key={pill.id} value={pill.id}>
                        {pill.label}
                      </option>
                    ))}
                  </select>
                ) : null}
              </div>

              {locations.length > 0 ? (
                <div
                  role="group"
                  aria-label="Filtrar por local de prática"
                  className="lg:hidden flex items-center gap-sm overflow-x-auto pb-xs -mx-page-margin px-page-margin no-scrollbar"
                >
                  {locationPills.map((pill) => {
                    const active = locationFilter === pill.id;
                    return (
                      <button
                        key={pill.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setLocationFilter(pill.id)}
                        className={`${PILL_BASE} ${
                          active
                            ? "z-10 border border-transparent text-on-primary"
                            : "bg-surface-card border border-outline text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface"
                        }`}
                      >
                        {active ? (
                          <SlidingPill layoutId="practice-filter-pill" className="-inset-px rounded-full bg-primary" />
                        ) : null}
                        <span className="relative">{pill.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : null}

              <section aria-label="Anotações clínicas" className="flex flex-col gap-md lg:gap-sm">
                {filteredNotes.length === 0 ? (
                  hasFilters ? (
                    <div className="bg-surface-card border border-outline rounded-lg p-page-margin flex flex-col gap-sm">
                      <p className="font-body text-body-md text-on-surface-secondary">
                        {queueTab === "research" && !searchQuery.trim() && locationFilter === "all"
                          ? "Nenhuma dúvida marcada para pesquisar."
                          : queueTab === "to_complete" && !searchQuery.trim() && locationFilter === "all"
                            ? "Nenhuma anotação pendente para completar."
                            : "Nenhuma anotação com esses filtros."}
                      </p>
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="self-start font-label text-label-md text-primary"
                      >
                        {queueTab !== "all" && !searchQuery.trim() && locationFilter === "all"
                          ? "Ver todas"
                          : "Limpar filtros"}
                      </button>
                    </div>
                  ) : (
                    <div className="bg-surface-card border border-outline rounded-lg p-page-margin flex flex-col gap-sm">
                      <h2 className="font-title text-title-md text-on-surface">
                        Seu caderno de campo ainda está vazio.
                      </h2>
                      <p className="font-body text-body-md text-on-surface-secondary">
                        Registre condutas, achados e dúvidas da prática. O que você marcar para
                        pesquisar depois pode virar tema de estudo.
                      </p>
                      <button
                        type="button"
                        onClick={() => startNote()}
                        className="self-start inline-flex items-center gap-xs px-md py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90"
                      >
                        <Plus className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span>Registrar primeira anotação</span>
                      </button>
                    </div>
                  )
                ) : (
                  dayGroups.map((group) => (
                    <div key={group.key} role="group" aria-label={group.label} className="flex flex-col gap-sm lg:gap-xs">
                      <h2 className="pt-xs font-label text-label-sm text-on-surface-secondary">
                        {group.label}
                      </h2>
                      {group.notes.map((note) => (
                        <PracticeNoteCard
                          key={note.id}
                          note={note}
                          subjectName={note.subjectId ? subjectNames.get(note.subjectId) : undefined}
                          showMeta={false}
                          selected={activeNote?.id === note.id}
                          onSelect={() => selectNote(note)}
                          onConvertToTopic={
                            queueTab === "research" && onConvertNoteToTopic
                              ? () => onConvertNoteToTopic(note)
                              : undefined
                          }
                        />
                      ))}
                    </div>
                  ))
                )}
              </section>
            </>
          )}
        </main>
      </div>

      <section
        aria-label="Editor da anotação clínica"
        className="hidden lg:flex lg:flex-col lg:justify-between lg:h-full lg:overflow-y-auto bg-surface-card p-xl"
      >
        {selection.draft || activeNote ? (
          <m.div
            key={editorKey}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.15, ease: EASE_CLINICAL }}
            className="flex-1 flex flex-col"
          >
            <PracticeNoteEditor
              note={activeNote}
              draftContext={selection.draft}
              fallbackSemesterId={activeSemesterId || semesters[0]?.id || ""}
              todayKey={toDateKey(now)}
              semesters={semesters}
              locations={locations}
              subjects={subjects}
              onSave={onSaveNote}
              onCreated={(saved) => {
                setRecentlyCreated(saved);
                // The draft may save on its way out (user already moved on): only adopt it if still open.
                const draftKey = editorKey;
                setSelection((s) =>
                  s.key === draftKey && s.draft ? { ...s, noteId: saved.id, draft: null } : s,
                );
              }}
              onDelete={onDeleteNote}
              onConvertToTopic={onConvertNoteToTopic}
              onNewNote={() => startNote()}
              onEdit={() => {
                // Pin the implicitly shown note so a filter change can't swap it mid-edit.
                const pinned = activeNote;
                if (!pinned) return;
                setSelection((s) =>
                  s.noteId || s.draft ? s : { key: pinned.id, noteId: pinned.id, draft: null },
                );
              }}
            />
          </m.div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center gap-md text-center">
            <p className="font-body text-body-md text-on-surface-secondary">
              {hasSemesters
                ? "Selecione uma anotação à esquerda ou comece uma nova."
                : "Cadastre um período acadêmico para começar seu caderno de campo."}
            </p>
            {hasSemesters ? (
              <button
                type="button"
                onClick={() => startNote()}
                className="inline-flex items-center gap-xs px-md py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90"
              >
                <Plus className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Nova anotação</span>
              </button>
            ) : null}
          </div>
        )}
      </section>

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
