# Practice capture: guided debrief, quick capture, practice day

Date: 2026-12-13 · Status: draft, awaiting user approval

## Intent

MedFlow's users (med students — the developer's girlfriend and her friends) can't take notes during practice: the routine is rushed and phones often aren't allowed during care. They do get the phone out **in breaks** (few minutes, in a hurry) and **on the way back** (more time, fresh memory). The app should serve those two moments instead of expecting notes "on the spot":

- **Quick capture** for breaks: one field, under 5 seconds, sorted later.
- **Guided debrief** for the way back: a short script (saw / did / to research) instead of a blank page.
- **Practice day on the note**, because notes are now written hours (or a day) later and must land on the right day of the diary.

## Goals

1. After today's practice ends (until midnight), the Practice tab card and the Today screen invite "Registrar a prática de hoje (2 min)"; the Prática tab shows a dot while it's pending.
2. Guided debrief sheet → one note with "Vi" / "Fiz" sections + one separate `#pesquisar` note per doubt line, all tied to that practice (day, subject, location).
3. Quick capture bar at the top of the Practice tab (also reachable from a "Nota rápida" app-icon shortcut on Android) → note marked "para completar"; optional "É uma dúvida" toggle sends it straight to "A pesquisar".
4. "Para completar (n)" section in the Practice tab; a note leaves it as soon as it is edited and saved.
5. Every note has a **practice day** (defaults to the practice it came from, else today; editable in modal and desktop editor). The diary groups by practice day, falling back to the creation date for old notes.

## Non-goals

- Push notifications at the end of practice (next round, together with syncing the manual Week A/B override, which is device-local today and would make the server fire on the wrong week for fortnightly practices).
- In-app audio recording or photos (LGPD risk with patients around, plus storage/sync weight). Dictation = the keyboard's own microphone; the UI just hints at it.
- App-icon badge for a pending debrief (badge stays reviews-only; my call — revisit with push).

## Anti-goals

- Quick capture slower than opening the phone's own notes app.
- A debrief that feels like a form: every field optional, no required title.
- Patient identifiers encouraged anywhere (keep `PatientPrivacyHint` on every free-text field).
- Losing a half-written debrief when the sheet is closed by accident.

## Approaches (decided in chat)

- **Reminder:** in-app only now (card + tab dot), server push later — chosen. Server push now was weighed: only works with an account + push enabled, needs Edge Function changes and a redeploy, and has the parity-override bug above. Device-scheduled local notifications are not viable for a PWA.
- **Debrief output:** one note + one note per doubt (my call) vs. a single note with everything. Separate doubt notes are what feed "A pesquisar" → "Virar tema", so each doubt becomes its own study topic.
- **"Para completar" marker:** explicit persisted flag `needsReview` (my call) vs. deriving it (e.g. auto title) — derivation breaks as soon as the user edits the auto title.

## Design

### Data (schema change — follows the AGENTS.md checklist)

`FieldNote` gains:
- `practiceDate: string | null` — `YYYY-MM-DD`, the day of the practice the note is about. `null` for old notes (fallback: local date of `createdAt`).
- `needsReview: boolean` — `true` for quick captures until first edit. Default `false`.

Dexie `version(4)` (no index change needed beyond carrying stores), `schema.sql` `ALTER TABLE public.field_notes ADD COLUMN IF NOT EXISTS practice_date date, ADD COLUMN IF NOT EXISTS needs_review boolean NOT NULL DEFAULT false;`, `cloudSync` mappers, backup schema (`.optional()`/defaults), repository round-trip test. The user must run the SQL in the Supabase SQL Editor.

### Debrief prompt

- Pure rule in `practiceTabEngine`: `selectDebriefPrompt(featured, notes, dismissedKeys)` → the practice to debrief when `featured.status === "ended"` and there is no note with `practiceDate === featured.dateKey` and the same class subject/location, and it wasn't dismissed. Dismissal ("Agora não") is per `classId:dateKey`, stored in localStorage `medflow_debrief_dismissed_v1` (keeps last 14 days).
- **Practice tab:** the practice card's primary button becomes "Registrar a prática de hoje (2 min)" when ended; "Agora não" link beside it.
- **Today:** the next-practice area shows the same prompt card while it's pending (small component in `components/today/`, Today screen only wires it).
- **Tab bar / sidebar:** dot on "Prática" while a prompt is pending.

### Debrief sheet (`components/practice/PracticeDebriefSheet.tsx`, `ModalSheet`)

```
Como foi a prática?           TO · CITHABS · Qua, 16 Dez [dia ▾]
O que eu vi      [textarea — casos, achados, sinais]
O que eu fiz     [textarea — procedimentos, condutas]
O que preciso pesquisar  [uma dúvida por linha]
🛈 Dica: use o microfone do teclado para ditar.  (privacy hint)
                                   [Salvar registro]
```

- On save (pure `buildDebriefNotes(input)` in a new `src/lib/debriefEngine.ts`, unit-tested):
  - If "vi" or "fiz" has text → one note, title `Prática de 16 Dez · CITHABS`, content `## O que eu vi\n…\n\n## O que eu fiz\n…` (empty sections omitted), tags `["pratica"]`.
  - Each non-empty line of "pesquisar" → one note, title = the line (trimmed, max 120 chars), `researchLater: true`.
  - All notes: `practiceDate`, `semesterId`, `subjectId`, `locationId` of the practice; `needsReview: false`.
  - Nothing typed → button disabled.
- Unsaved text survives an accidental close: kept in localStorage per `classId:dateKey` until saved (`medflow_debrief_draft_v1`).
- Toast: "Registro salvo: 1 nota e 2 dúvidas para pesquisar."

### Quick capture (`components/practice/QuickCaptureBar.tsx`)

- Top of the Practice tab (above the practice card on mobile, above the list on desktop): one-line input "Anotar rápido…", send button, chip "É uma dúvida".
- Enter/send → note: title = first line (max 120 chars, min 2 — else "Nota rápida de 16 Dez"), content = full text, `needsReview: !isDoubt`, `researchLater: isDoubt`, `practiceDate` = today; subject/location prefilled from today's practice when there is one (ongoing or ended), else empty. Field clears, focus stays, toast "Salvo em Para completar." (or "…em A pesquisar.").
- PWA manifest `shortcuts`: "Nota rápida" → `/?tab=pratica&quick=1`, which focuses the bar (Android; iOS ignores shortcuts).

### "Para completar (n)"

- Section like "A pesquisar", above it; rows open the note (modal on mobile, editor on desktop). Hidden when empty.
- `needsReview` becomes `false` on the first saved edit from the modal or the desktop editor (`buildNotePayload` sets it).

### Practice day in the editors

- `FieldNoteModal` and `PracticeNoteEditor` get a "Dia da prática" date input (default: `practiceDate ?? local createdAt date`). Notes opened from a practice ("Anotar sobre esta prática", Grade's "Nova anotação deste campo") default to that practice's date.
- `groupNotesByPracticeDay` keys by `practiceDate ?? createdAt local date`; `filterPracticeNotes` unchanged.

## Constraints

- Schema checklist in AGENTS.md (Dexie new version, `schema.sql` additive, cloudSync, backup, repository + mapping tests); SQL run manually by the user.
- Engines pure and tested; UI copy pt-BR; tokens; `m.*`; files >1000 lines not grown (Today gets a small extracted component).
- Field-note content never in push/digest payloads (unchanged).

## Left to the builder

- Exact placement of the quick bar on desktop and the dot styling.
- Motion of the new sections (follow DESIGN.md → Motion).
- Whether "Para completar" and "A pesquisar" share a list component.
