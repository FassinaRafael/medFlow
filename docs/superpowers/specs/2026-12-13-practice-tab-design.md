# Practice tab: polish + restructure

Date: 2026-12-13 · Status: approved by the user (design summary in chat), awaiting doc review

## Intent

The Practice tab (`PracticeNotesScreen`) is today a loose feed of field notes. It knows nothing about the user's practices (when, where, checklist) — that lives in Today, Grade and Settings. Goal: make the tab *the place of practice* — capture what was seen in the field with the least friction, and never lose the doubts raised there by turning them into study topics (which feed the D+1/D+7/D+15 reviews).

The user writes notes **on the same day as the practice**, so grouping by the note's creation date is correct and no schema change is needed.

## Goals

Round 1 — polish (no schema change):

1. Desktop "Nova anotação" no longer persists a placeholder note ("Nova anotação clínica" + `#conduta`).
2. Mobile (modal) and desktop (inline editor) share one draft/save logic; desktop editor gains the subject field.
3. Semester filter defaults to the active semester ("Todos os períodos" still available).
4. `#pesquisar` leaves the location pill row (it becomes section C).
5. Real empty states: first use vs. "no results with these filters".
6. Richer list cards: subject, location, date, tags (desktop too), pending-research marker.
7. "Virar tema de estudo" reachable for any note, on both editors.
8. Copy and a11y: header "Prática", clearer save status, filters are not a `tablist`.

Round 2 — restructure:

- **A. Practice card on top:** today's practice (until midnight, even after it ended) or else the next one: subject, location, day/time, Maps link, markable checklist, and "Anotar sobre esta prática" with semester/subject/location prefilled.
- **B. Diary grouped by practice day:** notes grouped by local date of `createdAt` + location, e.g. "Seg, 8 dez · Hospital X · 3 notas".
- **C. "A pesquisar" inbox:** notes flagged `researchLater` / `#pesquisar`, each with "Virar tema de estudo"; empties itself because conversion already clears the flag (`resolveSourceNote` in `App.tsx`).

## Non-goals

- No schema / Supabase / backup change (no `practiceDate` field).
- Today screen stays as is (its next-practice card is not refactored).
- Managing practice locations inside the tab (stays in Settings → Grade).
- Post-practice nudge on Today (idea D) and location stats (idea E) — later.

## Anti-goals

- Empty or placeholder notes saved without the user writing anything.
- Losing typed text when switching notes or filters.
- Mobile capture getting slower (FAB → modal stays one tap).
- Breaking autosave, delete-with-undo or the focus-after-undo behaviour.

## Approaches considered

**Unifying the editors**
1. *Shared pure module, keep modal (mobile) + inline split view (desktop)* — **chosen.** Removes duplicated rules (tags, subject reconciliation, diff, payload) with low risk; each surface keeps the interaction that suits it.
2. Desktop also uses the modal — simplest, but throws away the split view that makes desktop editing fast.
3. One editor component rendered in both modal and pane — most DRY, but a larger refactor of two different save models (explicit save vs. autosave) for little user-visible gain.

**Grouping notes by practice day**
1. *By `createdAt` local date + location* — **chosen** (user confirmed notes are written the same day). Zero schema cost.
2. New `practiceDate` / `classSessionId` field — correct for late notes, but needs Dexie version, `schema.sql`, sync, backup; not worth it given the user's habit.

## Design

### Layout

```
Mobile (stacked)                       Desktop (38% list | 62% editor)
┌──────────────────────────────┐       ┌────────────────┬─────────────────────┐
│ Prática            [P6 ▾]    │       │ Prática [P6 ▾] │  editor (as today,  │
│ ┌ Hoje · 14:00 ─────────────┐│       │ [Próxima prát.]│  + subject select)  │
│ │ Clínica Médica · Hosp. X  ││       │ [A pesquisar 2]│                     │
│ │ ☐ jaleco ☑ estetoscópio  ││       │ [busca]        │                     │
│ │ [Anotar sobre esta prática]│       │ [Todos][Hosp X]│                     │
│ └───────────────────────────┘│       │ Seg, 8 dez ·…  │                     │
│ A pesquisar (2)               │       │   card         │                     │
│  · Dose de amoxicilina [Tema] │       │ Qui, 4 dez ·…  │                     │
│ [busca] [Todos][Hosp X]…      │       │   card         │                     │
│ Seg, 8 dez · Hosp. X · 3 notas│       └────────────────┴─────────────────────┘
│   card / card / card          │
│                           (+) │
└──────────────────────────────┘
```

### A. Practice card (`src/components/practice/PracticeSessionCard.tsx`)

- Which practice: pure `selectFeaturedPractice(classes, now, weekParity)` in `src/lib/practiceTabEngine.ts`: if the active semester has a practice class **today** (by parity), return it — before, during or after it (until midnight); otherwise fall back to `findNextPractice` (`scheduleEngine.ts`). Returns `{ classSession, dateKey, isToday, status: "upcoming" | "ongoing" | "ended" }`.
- Label: "Hoje · 14:00–18:00" / "Agora" / "Hoje, encerrada" / "Qui, 11 dez · 14:00".
- Checklist: location's `defaultChecklist`, state from `checklistStates` keyed by `(classId, dateKey)` — same toggle handler Today uses (`App.tsx` `onToggleChecklistItem`). Hidden if the location has no checklist. Maps link when `mapsUrl`.
- CTA "Anotar sobre esta prática" only when `isToday` (my call: a note created before a future practice would land on today's group in the diary); for a future practice the card shows day/time, Maps and checklist only. Mobile → `FieldNoteModal` with `defaultContext` (reuse `openFieldNoteForClass`); desktop → inline draft prefilled with the same context.
- Hidden entirely when the semester has no practice class; the tab must still work without it.
- `App.tsx` passes `classes`, `checklistStates`, `now` (from `useNow()`), `weekParity`, `onToggleChecklistItem`, `onCreateNoteForClass` to `PracticeNotesScreen`.

### B. Diary (`groupNotesByPracticeDay` in `practiceTabEngine.ts`)

- Input: already filtered notes (semester, location, search). Group key: `toDateKey(local createdAt)` + `locationId` (null → "Sem local"). Groups sorted by date desc, notes inside by `createdAt` desc.
- Group header: "Seg, 8 dez · Hospital X · 3 notas" (pt-BR, `dateUtils`; singular "1 nota").
- Cards: title, 2-line content preview, subject name when set, tags (desktop too, compact), amber `#pesquisar` marker. Location/date move to the group header, so the card drops the per-card location pill.

### C. "A pesquisar" inbox (`src/components/practice/ResearchInbox.tsx`)

- Notes of the current semester filter with `researchLater || tags.includes("pesquisar")`, newest first; up to 3 shown, "Ver todas (n)" expands inline.
- Row: title, short date, "Virar tema" button → `onConvertNoteToTopic` (existing `StudyTopicModal` flow; on success the flag is cleared and the row disappears). Tapping the row opens the note.
- Hidden when empty. Inbox notes still appear in the diary.

### Round 1 details

- **Shared draft logic** `src/lib/fieldNoteDraft.ts` (pure, tested): `parseTags(raw, researchLater)`, `reconcileSubjectForSemester(subjectId, semesterId, subjects)`, `isDraftUnchanged(note, draft)`, `buildNotePayload(...)`. `PracticeNotesScreen` (inline) and `FieldNoteModal` both use it.
- **Desktop new note = in-memory draft** shown in the editor pane (no id). It is persisted on the first autosave/blur where `title.trim().length >= 2` **or** content is non-empty; if the title is empty at that point, it gets "Anotação de 8 dez" (my call — prevents losing text typed before a title). Leaving an untouched draft (other note, filter change, tab change) discards it silently. Default location: the active location filter, else none (no more `locations[0]`); no default tags.
- **Inline editor** gains a subject `<select>` (subjects of the note's semester, "Sem disciplina"). "Virar tema de estudo" is always shown (secondary style when not `#pesquisar`); same in the modal.
- **Filters:** semester state initialises to `activeSemesterId` (fallback "all"). Location pills: "Todos os locais" + locations; buttons with `aria-pressed`, wrapper `role="group"`. `#pesquisar` pill removed (section C replaces it).
- **Empty states:** no notes in scope and no filters → short explanation of what the notebook is for + "Registrar primeira anotação" (+ points at the practice card when present). Filters/search active with no match → "Nenhuma anotação com esses filtros." + "Limpar filtros".
- **Copy:** title "Prática"; status: "Salvando…" / "Salvo" / "Dê um título com 2+ caracteres" / nothing when idle.
- **Size:** `PracticeNotesScreen.tsx` is ~930 lines; new UI goes to `src/components/practice/` (card, inbox, diary group, inline editor) so the screen shrinks, not grows.

## Constraints

- DESIGN.md tokens only (dark mode), `m.*` from `motion/react`, pt-BR copy, English code.
- Engines pure (`now`/`todayKey` as params) and unit-tested in `src/lib/__tests__`.
- Deletions keep going through `deleteFieldNoteWithUndo`; `focusNoteRequest` keeps working.
- Green gate: `npm test` + `npm run build`; manual check at 390px and 1194px, light and dark.

## Left to the builder

- Exact component split inside `src/components/practice/` and prop names.
- Motion for inbox row removal and group expand (follow DESIGN.md → Motion).
- Whether the practice card is collapsible on mobile once the checklist is done.
- Order of commits (round 1 then round 2 is expected).
