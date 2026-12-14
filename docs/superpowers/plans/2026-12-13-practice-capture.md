# Practice Capture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Guided post-practice debrief, quick capture with "Para completar", and a practice day on every field note.

**Architecture:** Two new optional `FieldNote` fields persisted end-to-end (IndexedDB, Supabase, backup). Rules live in pure modules (`debriefEngine.ts`, `practiceTabEngine.ts`, `fieldNoteDraft.ts`); UI adds a debrief sheet, a quick capture bar, a "Para completar" list, a Today prompt card and a tab dot.

**Tech Stack:** Vite + React + TS, Dexie, Supabase, Zod, Vitest, motion/react.

**Spec:** `docs/superpowers/specs/2026-12-13-practice-capture-design.md`

## Global Constraints

- New fields: `practiceDate?: string | null` (`YYYY-MM-DD`), `needsReview?: boolean`; absent = `null` / `false` (old records, old backups, old cloud rows).
- Supabase: `ALTER TABLE public.field_notes ADD COLUMN IF NOT EXISTS practice_date date, ADD COLUMN IF NOT EXISTS needs_review boolean NOT NULL DEFAULT false;` — user runs it manually.
- localStorage keys: `medflow_debrief_dismissed_v1`, `medflow_debrief_draft_v1`.
- Copy pt-BR; `PatientPrivacyHint` on every free-text field; tokens; `m.*`; don't grow files >1000 lines.
- Green gate per commit: `npm test` + `npm run build`.

## Review Focus

1. A note created at 00:30 about yesterday's practice must group under the practice day, not the creation day → Task 2 test.
2. Debrief "pesquisar" with blank lines, bullets ("- ", "• ") and very long lines → one clean note per real line, title ≤120 chars → Task 2 test.
3. Old notes without the new fields (Dexie, backup JSON, cloud rows) keep working → Task 1 tests.
4. Debrief prompt must not reappear after a debrief was saved for that practice, nor after "Agora não" → Task 2 test.
5. Quick capture with a single character or only spaces → not saved / fallback title rules → Task 2 test.

---

### Task 1: Persist `practiceDate` and `needsReview`

**Files:** `src/types/domain.ts`, `src/db/repository.ts`, `src/lib/cloudSync.ts`, `src/lib/backupImport.ts`, `supabase/schema.sql`; tests `repository.test.ts`, `cloudSync.test.ts`, `backupImport.test.ts`.

**Interfaces — Produces:** `FieldNote.practiceDate?: string | null`, `FieldNote.needsReview?: boolean`; `fieldNoteInputSchema` accepts `practiceDate` (`/^\d{4}-\d{2}-\d{2}$/`, nullable, default null) and `needsReview` (default false); exported `toFieldNoteRow(n, userId)` and `fromFieldNoteRow(row): FieldNote` in cloudSync.

- [ ] **Step 1: Failing tests** — repository: `saveFieldNote({... practiceDate: "2026-12-16", needsReview: true})` round-trips both; omitted → `practiceDate: null, needsReview: false`. cloudSync: `toFieldNoteRow` maps to `practice_date` / `needs_review`; `fromFieldNoteRow` of a row without those columns → `null` / `false`. backupImport: a backup whose notes lack the fields parses with defaults.
- [ ] **Step 2:** run them → FAIL.
- [ ] **Step 3: Implement** in the five files (Dexie: no new version — no index change, Dexie stores extra props; schema.sql: append the ALTER TABLE).
- [ ] **Step 4:** tests PASS, suite + build green. Commit `feat: persist practice day and needs-review flag on field notes`.

### Task 2: Engines

**Files:** create `src/lib/debriefEngine.ts` + test; modify `src/lib/practiceTabEngine.ts`, `src/lib/fieldNoteDraft.ts` + their tests.

**Interfaces — Produces:**
- `noteDayKey(note: FieldNote): string` — `practiceDate ?? local date of createdAt` (practiceTabEngine; `groupNotesByPracticeDay` uses it).
- `debriefKey(classId: string, dateKey: string): string` → `${classId}:${dateKey}`.
- `selectDebriefPrompt(featured: FeaturedPractice | null, notes: FieldNote[], dismissed: string[]): FeaturedPractice | null` — featured with `status === "ended"`, no note with `practiceDate === dateKey && locationId === classSession.locationId`, key not dismissed.
- `isNeedsReview(note: FieldNote): boolean`.
- debriefEngine: `interface DebriefInput { saw: string; did: string; research: string; dateKey: string; semesterId: string; subjectId: string | null; locationId: string | null; locationName?: string }`; `buildDebriefNotes(input): FieldNotePayload[]` (summary note first when saw/did non-empty: title `Prática de ${formatShortPtDate(dateKey)}` + ` · ${locationName}` when set, content `## O que eu vi\n…\n\n## O que eu fiz\n…` omitting empty sections, tags `["pratica"]`; then one note per research line: strip leading `-`, `•`, `*`, numbering `1.`/`1)`, trim, skip empty, title ≤120 chars with `…`, content = full line if truncated else "", tags `["pesquisar"]`, `researchLater: true`); `parseDoubtLines(text): string[]`; `buildQuickNote(text, isDoubt, ctx: { dateKey; semesterId; subjectId; locationId }): FieldNotePayload | null` (null when trimmed text empty; title = first line ≤120 chars, or `Nota rápida de ${formatShortPtDate}` when first line <2 chars; content = full trimmed text; `needsReview: !isDoubt`, `researchLater: isDoubt`, tags `isDoubt ? ["pesquisar"] : []`).
- fieldNoteDraft: `FieldNoteDraft.practiceDate: string` (`""` = null); `draftFromNote` fills it from `note.practiceDate ?? ""`; `buildNotePayload` sets `practiceDate: draft.practiceDate || null` and `needsReview: false`; `isDraftUnchanged` compares `practiceDate` (treating undefined as null).

- [ ] **Step 1: Failing tests** with the Review Focus cases 1, 2, 4, 5 and: summary-only, doubts-only, empty input → `[]`; quick note doubt vs. non-doubt; `buildNotePayload` clears `needsReview`.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS + suite + build. Commit `feat: add debrief and quick capture rules`.

### Task 3: UI

**Files:** create `src/components/practice/PracticeDebriefSheet.tsx`, `QuickCaptureBar.tsx`, `NotesToCompleteList.tsx`, `src/components/today/PracticeDebriefPrompt.tsx`, `src/lib/debriefPrefs.ts` (dismissed + drafts in localStorage, try/catch, 14-day pruning); modify `PracticeSessionCard.tsx`, `PracticeNotesScreen.tsx`, `PracticeNoteEditor.tsx`, `FieldNoteModal.tsx`, `TodayScreen.tsx` (wire only), `BottomTabBar.tsx`, `SidebarNav.tsx`, `App.tsx`, `vite.config.ts` (manifest `shortcuts`).

**Interfaces — Consumes:** Task 2 functions; `onSaveNote` returns `Promise<FieldNote>`.
- App owns: `debriefPrompt` (from `selectDebriefPrompt(selectFeaturedPractice(currentClasses, now, effectiveWeekParity), fieldNotes, dismissed)`), `debriefTarget: FeaturedPractice | null` (sheet open), `handleSaveDebrief(payloads)` (saves sequentially, toast `Registro salvo: 1 nota e 2 dúvidas para pesquisar.` with correct singular/plural), `handleDismissDebrief(key)`.
- Practice tab: card shows "Registrar a prática de hoje (2 min)" + "Agora não" when prompt matches the featured practice; `QuickCaptureBar` on top (mobile + desktop list column); "Para completar (n)" above "A pesquisar"; `?quick=1` focuses the bar.
- Today: `PracticeDebriefPrompt` card above the next-practice block while pending (mobile and desktop).
- Tab dot on "Prática" in `BottomTabBar` and `SidebarNav` when `debriefPrompt` is non-null.
- Modal + desktop editor: "Dia da prática" `<input type="date">`; new notes from a practice default to its `dateKey`, others to today.

- [ ] **Step 1:** build components and wiring. **Step 2:** `npm test`, `npm run build` green. **Step 3:** browser at 390 / 1194, light + dark, with `page.clock` set to a practice end (advance with `runFor` before screenshots): prompt on Today and card, dot, debrief saves 1 + n notes grouped under the practice day, "Agora não" hides it, quick capture → Para completar → edit clears it, doubt chip → A pesquisar, draft survives closing the sheet. Commit `feat: add guided practice debrief and quick capture`.

### Task 4: Docs

- [ ] AGENTS.md key-files row (debriefEngine, debriefPrefs, new fields), DESIGN.md Practice tab line; commit `docs: document practice capture`; push; tell the user the SQL to run.
