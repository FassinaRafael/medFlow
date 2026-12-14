# Practice Tab Polish + Restructure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the Practice tab into the place of practice: shared note-draft rules, no junk notes, today's/next practice card with checklist, diary grouped by practice day, and an "A pesquisar" inbox.

**Architecture:** Two pure modules (`fieldNoteDraft.ts`, `practiceTabEngine.ts`) hold every rule and are unit-tested; `PracticeNotesScreen` becomes a thin composition of new components in `src/components/practice/`. No schema change; App passes the data Today already uses.

**Tech Stack:** Vite + React 19 + TS, Tailwind 4 tokens, motion/react (`m.*`), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-13-practice-tab-design.md`

## Global Constraints

- No change to `domain.ts`, Dexie, `schema.sql`, `cloudSync.ts`, backup schemas.
- UI copy pt-BR, code/tests/commits English; DESIGN.md tokens only (dark mode); `m.*` never `motion.*`.
- Engines pure: take `now: Date` / `todayKey` as params; dates via `src/lib/dateUtils.ts` in local time.
- Deletions keep using `onDeleteNote` (App's `deleteFieldNoteWithUndo`); `focusNoteRequest` keeps selecting the restored note.
- `PracticeNotesScreen.tsx` must end smaller than today (933 lines).
- Green gate per commit: `npm test` and `npm run build`.

## Review Focus

1. A note created at 23:30 local (UTC next day) must group under the local day → test in Task 2.
2. A note whose location was deleted groups under "Sem local", not a crash or blank → test in Task 2.
3. Weekend: no "today" practice; the card shows the next weekday practice → test in Task 2.
4. Two practices today: show the ongoing one, else the next upcoming, else the last ended → test in Task 2.
5. Text typed in a desktop draft without a title is saved (fallback title) when the user switches note/filter, never lost → test in Task 1 (`resolveDraftTitle`) + manual check in Task 3.

---

### Task 1: Shared field-note draft rules

**Files:**
- Create: `src/lib/fieldNoteDraft.ts`
- Test: `src/lib/__tests__/fieldNoteDraft.test.ts`
- Modify: `src/components/FieldNoteModal.tsx`

**Interfaces:**
- Produces:
  - `interface FieldNoteDraft { title: string; content: string; tagsRaw: string; locationId: string; semesterId: string; subjectId: string; researchLater: boolean }` (empty string = null id)
  - `parseTags(raw: string, researchLater: boolean): string[]`
  - `reconcileSubjectForSemester(subjectId: string | null, semesterId: string, subjects: Subject[]): string | null`
  - `resolveDraftTitle(title: string, content: string, fallbackDateKey: string): string | null` — trimmed title if ≥2 chars; `Anotação de ${formatShortPtDate(fallbackDateKey)}` if content has non-space text; else `null` (nothing to save).
  - `buildNotePayload(draft: FieldNoteDraft, title: string, subjects: Subject[]): Omit<FieldNote, "id" | "createdAt">` (applies parseTags, reconcile, `|| null`)
  - `isDraftUnchanged(note: FieldNote, payload: Omit<FieldNote, "id" | "createdAt">): boolean`
  - `draftFromNote(note: FieldNote): FieldNoteDraft`

- [ ] **Step 1: Write failing tests** — `parseTags("#Conduta, cirurgia ,", false)` → `["conduta","cirurgia"]`; `parseTags("conduta", true)` → `["conduta","pesquisar"]`; `parseTags("pesquisar, x", false)` → `["x"]`; reconcile keeps a subject of the target semester and returns `null` for one of another semester; `resolveDraftTitle("  Dor torácica ", "", k)` → `"Dor torácica"`; `resolveDraftTitle("", "PA 180x110", "2026-12-08")` → `"Anotação de " + formatShortPtDate("2026-12-08")`; `resolveDraftTitle("a", "  ", k)` → `null`; `isDraftUnchanged` true for `buildNotePayload(draftFromNote(n), n.title, subjects)` and false after a tag change.
- [ ] **Step 2: Run** `npx vitest run src/lib/__tests__/fieldNoteDraft.test.ts` → FAIL (module missing).
- [ ] **Step 3: Implement** `src/lib/fieldNoteDraft.ts`.
- [ ] **Step 4: Run** the test → PASS.
- [ ] **Step 5: Modal uses it** — `FieldNoteModal` replaces both inline tag parsers with `parseTags`, semester change uses `reconcileSubjectForSemester`; new note: tags `""` (no `conduta`), location from `defaultContext` else `""` (no `locations[0]`); "Virar tema de estudo" shown for any existing note (drop the `#pesquisar` condition).
- [ ] **Step 6:** `npm test` and `npm run build` → green. Commit `refactor: share field note draft rules`.

### Task 2: Practice tab engine

**Files:**
- Create: `src/lib/practiceTabEngine.ts`
- Test: `src/lib/__tests__/practiceTabEngine.test.ts`

**Interfaces:**
- Consumes: `findNextPractice`, `getClassesForDay`, `invertWeekParity` (scheduleEngine), `toDateKey`, `addDays`, `getIsoWeekday`, `timeToMinutes`, `formatShortPtDate` (dateUtils).
- Produces:
  - `interface FeaturedPractice { classSession: ClassSession; dateKey: string; isToday: boolean; status: "upcoming" | "ongoing" | "ended" }`
  - `selectFeaturedPractice(classes: ClassSession[], now: Date, weekParity: WeekParity): FeaturedPractice | null` — weekday with practices today: ongoing (start ≤ now < end) else first upcoming else last ended; otherwise `findNextPractice(classes, iso, iso > 5 ? 0 : minutes, weekParity)` with `dateKey = addDays(today, daysAhead)`, status `"upcoming"`.
  - `interface PracticeNoteFilters { semesterId: string | "all"; locationId: string | "all"; query: string }`
  - `filterPracticeNotes(notes: FieldNote[], filters: PracticeNoteFilters, locationNames: Map<string, string>): FieldNote[]` — same match rules as today's screen (title, content, location name, tags; lowercase), sorted `createdAt` desc.
  - `isResearchPending(note: FieldNote): boolean` (`researchLater || tags.includes("pesquisar")`)
  - `interface PracticeDayGroup { key: string; dateKey: string; locationId: string | null; label: string; notes: FieldNote[] }`
  - `groupNotesByPracticeDay(notes: FieldNote[], locationNames: Map<string, string>): PracticeDayGroup[]` — key `${dateKey}|${locationId ?? "none"}`; `dateKey = toDateKey(new Date(createdAt))`; label `"<Seg>, <8 dez> · <Local|Sem local> · <n> nota(s)"`; groups by dateKey desc (ties: location label asc), notes desc.
  - `formatPracticeWhen(featured: FeaturedPractice, now: Date): string` — `"Agora · até 18:00"`, `"Hoje · 14:00–18:00"`, `"Hoje, encerrada"`, `"Amanhã · 14:00–18:00"`, `"Qui, 11 dez · 14:00–18:00"`.

- [ ] **Step 1: Write failing tests** (build `now` with `new Date(2026, 11, 8, 15, 0)` = Monday; fixtures with `dayOfWeek`, `frequency: "weekly"`, `classType: "practice"`):
  - ongoing at 15:00 for 14:00–18:00 → status `"ongoing"`, `isToday`, dateKey `"2026-12-08"`.
  - at 19:00 same class → `"ended"`, still today (Review Focus 4: with a second practice 20:00–22:00 → that one, `"upcoming"`).
  - Saturday `new Date(2026, 11, 13, 10, 0)` with Monday practice → dateKey `"2026-12-15"`, `isToday` false (Review Focus 3).
  - no practice classes → `null`.
  - grouping: note created `new Date(2026, 11, 8, 23, 30).toISOString()` → group dateKey `"2026-12-08"` (Review Focus 1); note with `locationId` absent from the map → label contains `"Sem local"` (Review Focus 2); two notes same day + location → one group, count `"2 notas"`; one note → `"1 nota"`.
  - filter: semester/location/query each exclude; query matches location name and tag.
  - `formatPracticeWhen` for the four statuses above.
- [ ] **Step 2: Run** `npx vitest run src/lib/__tests__/practiceTabEngine.test.ts` → FAIL.
- [ ] **Step 3: Implement** `src/lib/practiceTabEngine.ts` (weekday labels via `getWeekdayShortLabel`/`formatShortPtDate` — check their exact output in the test and adapt labels to match "Seg, 8 dez").
- [ ] **Step 4: Run** → PASS. `npm test` + `npm run build` green. Commit `feat: add practice tab engine`.

### Task 3: Round 1 UI — editor, filters, cards, empty states

**Files:**
- Create: `src/components/practice/PracticeNoteEditor.tsx` (desktop inline editor: existing note or draft)
- Create: `src/components/practice/PracticeNoteCard.tsx`
- Modify: `src/screens/PracticeNotesScreen.tsx`

**Interfaces:**
- Consumes: Task 1 module; `filterPracticeNotes`, `isResearchPending` (Task 2).
- Produces:
  - `PracticeNoteEditor` props: `{ note: FieldNote | null; draftContext: FieldNoteDefaultContext | null; todayKey: string; semesters; locations; subjects; onSave(payload, {silent}): Promise<FieldNote>; onCreated(note: FieldNote): void; onDelete(noteId): Promise<void>; onConvertToTopic?(note): void; onNewNote(): void; registerFlush(fn: () => Promise<void>): void }`. `note === null` = draft mode.
  - `PracticeNoteCard` props: `{ note; subjectName?: string; selected: boolean; showLocation: boolean; locationName?: string; onSelect(): void }`.
- [ ] **Step 1: Editor** — move the inline editor JSX + autosave (400 ms debounce, flush on blur/unmount) out of the screen. Draft mode: nothing persisted until `resolveDraftTitle` returns non-null; first save calls `onSave` without id, then `onCreated(saved)` so the screen selects it; status copy "Salvando…" / "Salvo" / "Dê um título com 2+ caracteres" (only when title has 1 char and content is empty) / nothing when idle. Add subject `<select>` ("Sem disciplina" + subjects of `draft.semesterId`). "Virar tema de estudo" always visible for a persisted note (primary-container style when pending research, outline style otherwise). Delete flow unchanged (flush pending, then `onDelete`).
- [ ] **Step 2: Screen** — `selectedSemesterId` initial `activeSemesterId || "all"`; location pills: "Todos os locais" + locations, `role="group"` + `aria-label`, buttons `aria-pressed`; remove the `#pesquisar` pill; title "Prática"; desktop "Nova anotação" sets draft mode with `draftContext = { semesterId: target, locationId: activeLocationFilter ?? null }` (no `onSaveNote` call); `handleCreateInlineNote` removed. Before changing selection/filters call the editor's registered flush.
- [ ] **Step 3: Empty states** — no notes in the chosen semester and no location filter/query → "Seu caderno de campo ainda está vazio." + one line "Registre condutas, achados e dúvidas da prática — o que for marcado #pesquisar vira tema de estudo." + "Registrar primeira anotação"; otherwise empty result → "Nenhuma anotação com esses filtros." + "Limpar filtros" (resets location + query).
- [ ] **Step 4: Cards** — `PracticeNoteCard`: title, 2-line preview, subject name when set, tags on all sizes (compact), amber `#pesquisar` when `isResearchPending`; location chip only when `showLocation` (true in this task, false once grouped in Task 4).
- [ ] **Step 5: Verify** `npm test`, `npm run build` green; `npm run dev` and at 1194px: Nova anotação + leave untouched → no note created; type content only, click another note → note saved as "Anotação de …" (Review Focus 5); subject select persists; at 390px FAB → modal without `conduta` tag. Commit `feat: polish practice tab editor, filters and empty states`.

### Task 4: Round 2 UI — practice card, research inbox, diary groups

**Files:**
- Create: `src/components/practice/PracticeSessionCard.tsx`, `src/components/practice/ResearchInbox.tsx`
- Modify: `src/screens/PracticeNotesScreen.tsx`, `src/App.tsx`

**Interfaces:**
- Consumes: `selectFeaturedPractice`, `formatPracticeWhen`, `groupNotesByPracticeDay`, `isResearchPending` (Task 2); `PracticeNoteCard` (Task 3).
- Produces (new `PracticeNotesScreen` props, wired in App): `classes={currentClasses}`, `checklistStates`, `now`, `weekParity={effectiveWeekParity}`, `isReadOnly={currentSemester?.isArchived ?? false}`, `onToggleChecklistItem(classId, dateKey, item)` (same body as Today's), `onCreateNoteForClass={openFieldNoteForClass}`.
- [ ] **Step 1: `PracticeSessionCard`** `{ featured: FeaturedPractice; subject?: Subject; location?: PracticeLocation; checkedItems: string[]; now: Date; isReadOnly: boolean; onToggleItem(item): void; onAnnotate(): void }` — eyebrow "Prática de hoje" / "Próxima prática", subject name, `formatPracticeWhen`, location + "Abrir no Maps" when `mapsUrl`, checklist with `AnimatedCheckIcon` and "x/y" count (hidden when no items), CTA "Anotar sobre esta prática" only when `featured.isToday` and not read-only. Screen renders it above search when `selectFeaturedPractice` is non-null; `onAnnotate` → mobile `onCreateNoteForClass(cls)`, desktop draft mode with context `{ semesterId, subjectId, locationId }` of the class.
- [ ] **Step 2: `ResearchInbox`** `{ notes: FieldNote[]; onOpen(note): void; onConvert(note): void }` — heading "A pesquisar (n)", first 3 then "Ver todas (n)" / "Mostrar menos"; row = title + short date + "Virar tema" button; hidden when empty. Source: notes of the semester filter (ignoring location/query) where `isResearchPending`, newest first.
- [ ] **Step 3: Diary** — replace the flat feed with `groupNotesByPracticeDay(filtered, names)`: sticky-free group header (`font-label text-label-sm`, secondary color) + cards with `showLocation={false}`.
- [ ] **Step 4: Verify** `npm test`, `npm run build` green; browser 390px and 1194px, light and dark: card shows today's practice (seed data), checklist toggles persist and match Today, Annotate prefills subject/location, inbox Virar tema → row disappears after creating the topic, groups labelled correctly. Commit `feat: add practice card, research inbox and day groups to practice tab`.

### Task 5: Docs

**Files:** Modify `AGENTS.md` (Key files row for `practiceTabEngine.ts` / `fieldNoteDraft.ts` / `src/components/practice/`), `DESIGN.md` (Practice tab section if one exists, else a short entry next to the Today notes).

- [ ] **Step 1:** add the rows/lines; **Step 2:** commit `docs: document practice tab structure`; push branch.
