# MedFlow — Agent Guide

Local-first PWA for medical students: fortnightly class schedule (Week A/B), free-window planner with focus timer, attendance, exam prep, spaced reviews (D+1/D+7/D+15) and clinical field notes. Optional Supabase sync. Deployed on Vercel. Product overview: `README.md`.

Single source of project instructions for **every** AI tool (Antigravity, Claude Code, …). `CLAUDE.md` only imports this file — edit here, never there.

Workspace rules from `../../AGENTS.md` apply (English code & commits, Portuguese chat, auto commit + push on green). This file only adds project specifics.

## Multi-tool workflow

This project is developed alternately with Antigravity and Claude Code. Shared context lives **in the repo**, never only in a tool's private memory.

- **Session start:** read `HANDOFF.md`, then run `git status` and `git log --oneline -10` to see what the other tool left (uncommitted work included).
- **During work:** small, descriptive Conventional Commits; commit + push on green so the other tool sees it in `git log`.
- **Durable knowledge** (conventions, gotchas, decisions) goes into this file or `DESIGN.md`, not into tool memory.
- **No concurrent edits:** never run both tools on the same working tree at the same time. If parallel work is needed, one tool uses a separate branch / `git worktree`.

### Handoff rule

Update `HANDOFF.md` (overwrite its sections, keep it short) **only** when:

1. the user asks for it ("atualiza o handoff", "faz o handoff", etc.), **or**
2. the session is about to end because the context/token budget is running out — do it before stopping, while there is still room to write it.

Do not update it at the end of every task otherwise. After updating, commit it (`docs: update handoff`) and push.

## Commands

- `npm run dev` — Vite dev server (works without Supabase; seeds demo data).
- `npm test` — Vitest (`src/lib/__tests__`, uses `fake-indexeddb`).
- `npm run build` — `tsc --noEmit` + `vite build`. **Green gate = `npm test` and `npm run build` both pass.**
- Never read `.env.local`; variable names are in `.env.example`.

## Architecture

```
App.tsx ──useLiveQuery (dexie-react-hooks)──▶ props ──▶ screens/, components/
        │ writes
        ▼
src/db/repository.ts ──▶ IndexedDB (Dexie, src/db/medflowDb.ts)   ← local source of truth
        │ if signed in
        ▼
queueCloudOperation (src/lib/cloudSync.ts) ──▶ localStorage outbox ──▶ serialized flush ──▶ Supabase
```

- **All writes go through `repository.ts`.** Never write to `db.*` tables from components. Each mutation updates IndexedDB, then calls `queueCloudOperation(...)` when `shouldSyncCloud(database)`.
- **Engines in `src/lib/*Engine.ts` are pure** (no Dexie, no React, no `Date.now()` hidden inside; take `todayKey`/`referenceDate` as params). Put business rules here and unit-test them.
- `App.tsx` is the only place with `useLiveQuery`; it loads data and passes it down as props. It also holds global state and navigation: `AppTab = "hoje" | "grade" | "estudos" | "pratica"`, overlays `"settings" | "import"`.
- Sign-in: `syncOnSignIn` pulls cloud → local. New accounts start clean (demo seed is local-only).
- IDs are UUIDs (`generateUuid`); legacy non-UUID ids are remapped by `remapLegacyIdsToUuids`.

## Key files

| Area | File |
| :--- | :--- |
| Domain types + Zod schemas | `src/types/domain.ts` |
| Dexie schema (versions 1–4) | `src/db/medflowDb.ts` |
| CRUD + sync enqueue | `src/db/repository.ts` |
| Sync, outbox, snapshot mapping (camelCase ↔ snake_case) | `src/lib/cloudSync.ts` |
| Week A/B parity, day timeline | `src/lib/scheduleEngine.ts` |
| Free windows, time-grid, occupancy | `src/lib/freeWindowEngine.ts` |
| Global minimizable focus timer (wall-clock persisted in localStorage, floating bar across tabs) | `src/lib/focusTimerEngine.ts`, `src/hooks/useFocusTimer.ts`, `src/components/FloatingFocusBar.tsx` |
| Spaced reviews, exam urgency, adaptive rating (`planReviewAdjustment`), exam readiness (`computeExamReadiness`, respects optional `StudyTopic.examId`) | `src/lib/studyEngine.ts` |
| "Reorganizar atrasadas": spread overdue reviews (≤3/day, nearest exam first) — kept out of `studyEngine` so the digest bundle stays fresh | `src/lib/overdueReviewsEngine.ts` + `setReviewDueDates` |
| Topic "dominado" (derived: all reviews done; a hard rating on the last one reopens it), subject mastery | `src/lib/topicMastery.ts` |
| Undo for deletions (cascade snapshot + restore) | `src/db/deletionUndo.ts` |
| Apply / undo a review rating | `src/db/reviewRating.ts` |
| Monthly calendar, exam prep suggestions | `src/lib/examPrepEngine.ts` |
| Weekly progress, focus goal | `src/lib/progressEngine.ts` (focus charts collapsed in `FocusWeekDetails.tsx`) |
| Review streak (main metric of the Progresso view) | `src/lib/reviewStreakEngine.ts` |
| Attendance stats | `src/lib/attendanceEngine.ts` |
| Daily digest (exams ≤7d, absence limits, overdue reviews) + pt-BR copy reusable for notifications | `src/lib/reminderEngine.ts` |
| Today screen alerts: "Atenção hoje" items (no overdue reviews) + dismissal for the day unless new/worse (`digestDismissal.ts`); one guide banner at a time, planner window from an empty timeline (skips the day's classes, e.g. the practice), review counts copy (`todayScreenEngine.ts`). Today reads `now` from App's `useNow()` (ticks on each full minute and on resume; the Grade's selected day follows a midnight crossing) | `src/lib/digestDismissal.ts`, `src/lib/todayScreenEngine.ts` |
| Notification permission, iOS/standalone detection, app badge, reminder prefs | `src/lib/notificationSupport.ts` |
| Service worker (precache, SPA fallback, push display, notification click) | `src/sw.ts` |
| Push payload contract, deep link `?tab=`, VAPID key decoding | `src/lib/pushPayload.ts` |
| Device push subscription (subscribe, store, refresh, test) | `src/lib/pushSubscription.ts` |
| Test push sender (Deno) | `supabase/functions/send-test-push/index.ts` |
| Daily digest: due time per time zone, notification text, prefs | `src/lib/digestScheduler.ts` |
| Daily digest server entry (row mappers, `composeUserDigest`), bundled for Deno | `src/lib/serverDigest.ts` → `supabase/functions/send-daily-digest/engine.js` |
| Daily digest sender (pg_cron every 15 min) | `supabase/functions/send-daily-digest/index.ts` + `supabase/cron.sql` |
| AI import prompt + pipe/JSON parser, sharing | `src/lib/scheduleImporter.ts` |
| JSON backup: export (`exportBackupJson`), Zod validation + reference checks (`parseBackupJson`), restore replacing local + cloud (`restoreBackupSnapshot`); UI in `BackupSettingsSection.tsx`. A new persisted field must also go into the backup schemas | `src/lib/backupExport.ts`, `src/lib/backupImport.ts` |
| Practice tab: featured practice (today's until midnight, else the next), notes grouped by local day + location, "A pesquisar" inbox, filters (`practiceTabEngine.ts`); shared field-note draft rules for modal and desktop editor — tags, subject per semester, draft saved only once it has a title or text (`fieldNoteDraft.ts`); UI in `src/components/practice/` | `src/screens/PracticeNotesScreen.tsx`, `src/lib/practiceTabEngine.ts`, `src/lib/fieldNoteDraft.ts` |
| Practice capture: post-practice debrief prompt (`selectDebriefPrompt`: today's practice ended, not dismissed, no summary note tagged `pratica` for that day + location) and notes (`buildDebriefNotes`: 1 summary + 1 `#pesquisar` note per doubt line), quick capture (`buildQuickNote` → "Para completar" via `needsReview`, or "A pesquisar"); dismissals and unsaved debrief drafts are device-local (`debriefPrefs.ts`). `FieldNote.practiceDate` drives the diary day (`noteDayKey`, fallback local `createdAt`) | `src/lib/debriefEngine.ts`, `src/lib/debriefPrefs.ts`, `src/components/practice/PracticeDebriefSheet.tsx`, `src/components/practice/QuickCaptureBar.tsx` |
| Settings list → detail: category ids, labels, row summaries (`settingsSections.ts`); one component per category + shared `SettingsGroup`/`SettingsLinkRow` in `src/components/settings/`. Open a category with `openSettings(section)` in `App.tsx` | `src/screens/SettingsScreen.tsx`, `src/lib/settingsSections.ts` |
| First-use hints: catalog, stored seen ids, one-at-a-time rule (`firstUseHints.ts`); state + context owned by App (`useFirstUseHints.tsx`); inline card `FirstUseHint`. A new hint = add its id to `FIRST_USE_HINT_IDS`, render `<FirstUseHint id when>` next to the feature, and mark it seen in App when the user does the action | `src/lib/firstUseHints.ts`, `src/hooks/useFirstUseHints.tsx`, `src/components/FirstUseHint.tsx` |
| Global instant search (`Ctrl+K` / `⌘K` and mobile search button) across notes, topics, exams, subjects, classes, locations | `src/lib/globalSearchEngine.ts`, `src/components/GlobalSearchModal.tsx` |
| Silent logging → `app_logs` | `src/lib/appLogger.ts` |
| Theme (light/dark/system) | `src/lib/theme.ts` + `:root.dark` in `src/index.css` |
| Demo seed (P6 A) | `src/data/seedData.ts` |
| Demo detection (by `code` + `createdAt`, ids get remapped), tour auto-open rule, "Primeiros passos" checklist (`computeGettingStarted`; device-local prefs in `gettingStartedPrefs.ts`) | `src/lib/onboardingEngine.ts` |
| Postgres DDL + RLS | `supabase/schema.sql` |

## Adding a new persisted field or entity (checklist)

1. Type + Zod schema in `src/types/domain.ts`.
2. Dexie: add a **new** `this.version(N+1)` in `medflowDb.ts` (never edit past versions).
3. `supabase/schema.sql`: append `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` / new table + RLS policy (`FOR ALL TO authenticated USING ((select auth.uid()) = user_id)`).
4. `cloudSync.ts`: snapshot read/replace, push/pull mappers, outbox operation type, `cloudMutations`.
5. `repository.ts`: mutation + `queueCloudOperation`.
5b. `src/lib/backupImport.ts`: add the field to the entity's Zod schema (unknown keys are stripped, so a missing field is silently lost on restore). Make it `.optional()`/`.default()` so older backups still parse.
6. Tests: engine logic + repository round-trip (`repository.test.ts`) + mapping (`cloudSync.test.ts`).
   If the entity can be deleted or is touched by a cascade, update `captureDeletionSnapshot` / `restoreDeletionSnapshot` in `deletionUndo.ts` and its round-trip test.
7. Remind the user to run the new SQL in the Supabase SQL Editor — it is not applied automatically.

## Conventions & gotchas

- **UI copy is pt-BR**; code, identifiers, tests and commits are English.
- Dates: `YYYY-MM-DD` "date keys" and `HH:mm` strings. Use `src/lib/dateUtils.ts` (`toDateKey`, `addDays`, `diffCalendarDays`, `timeToMinutes`) — they work in the device's local time. Avoid raw `Date` math and UTC conversions (`toISOString().slice(0,10)` shifts the day in UTC−3 evenings).
- `DayOfWeek` is `1..5` (Mon–Fri); `ClassFrequency` `weekly | week_a | week_b`.
- Styling: Tailwind 4 with tokens in `@theme` (`src/index.css`): `primary`, `surface*`, `on-surface*`, `outline`, `theory`, `practice`, `warning`, `error`. Use tokens, not raw palette colors, so dark mode keeps working (dark overrides live in `:root.dark`).
- `schema.sql` is not fully re-runnable: `CREATE POLICY` has no `IF NOT EXISTS`. Write additive migrations with `DROP POLICY IF EXISTS` before `CREATE POLICY`.
- localStorage keys are prefixed `medflow_` and suffixed `_v1` (onboarding, selected semester, parity overrides, focus goal, theme, sync outbox, banners).
- PWA uses `autoUpdate` + `skipWaiting`; Vercel serves `/sw.js` with no cache. The worker is custom (`injectManifest` → `src/sw.ts`); add worker behavior there, not in `vite.config.ts`. Every `push` must call `showNotification` (iOS revokes silent pushes).
- Push subscriptions are per device: `push_subscriptions` is written directly via Supabase (not `repository.ts`/outbox, not in the snapshot). Logout deletes this device's row before `signOut`. Push copy never includes field-note content.
- App icons: the glyph lives in `scripts/generate-icons.mjs`; run `npm run icons` (headless Edge/Chrome, no deps) after changing it and commit the PNGs in `public/icons/`. Notifications use `icon-192.png` + `badge-96.png` (white on transparent); `apple-touch-icon` must stay PNG.
- `send-daily-digest/engine.js` is **generated**: after changing `reminderEngine`, `digestScheduler`, `serverDigest` or what they import (study/attendance engines, `dateUtils`), run `npm run build:functions` and redeploy the function with both files. A test fails while the bundle is stale. Keep those modules free of DOM/Dexie imports.
- Daily digest: one push per user per local day (claim row in `notification_log`, unique per day), sent between the chosen time and +3h. pg_cron authenticates with the Vault secret `digest_cron_token` checked by `verify_digest_cron_token()` (service role only). `notification_prefs` is cloud-only (`digestPrefsStore.ts`).
- Edge Functions live in `supabase/functions/` (Deno, not type-checked by `tsc`). `send-test-push` is deployed with `verify_jwt=false` (the project uses the new API keys); it authenticates with `auth.getUser()` itself. Secrets: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`; front needs `VITE_VAPID_PUBLIC_KEY`.
- Animation: use `m.*` from `motion/react` (never `motion.*` — `<LazyMotion strict>` throws), tokens from `src/lib/motion.ts`, `SlidingPill` / `AnimatedCheckIcon` from `src/components/MotionPrimitives.tsx`, `AnimatedNumber` for counters that change, `Skeleton`/`SkeletonGroup` for loading areas (no "Carregando..." text). Panels that derive content from a nullable prop must use `useRetainedValue` so the exit animation has data. Rules in `DESIGN.md` → *Motion*; reusable patterns and the pitfalls we hit are in the workspace playbook `../../.agents/skills/design/references/motion-react-playbook.md`.
- **Every user-facing deletion goes through `deleteWithUndo` (App.tsx → `deletionUndo.ts`)**, never a bare `deleteX` + toast. `clearAllData` / `resetToSeed` are the only exceptions (explicit confirmation instead).
- Tailwind `max-w-sm|md|lg|xl` collide with our spacing tokens (`--spacing-md: 12px`, `--spacing-xl: 24px`) and resolve to those tiny widths. Use arbitrary values (`max-w-[36rem]`).
- `src/lib/appLogger.ts` must stay silent: never throw, sanitize payloads, no PII.
- Large files (>1000 lines): `TodayScreen.tsx` (free-window rows live in `components/today/FreeWindowCard.tsx`), `ImportScheduleScreen.tsx`, `App.tsx`, `FreeWindowPlannerSheet.tsx`, `cloudSync.ts`, `repository.ts`. Prefer extracting new code into separate components/modules instead of growing them.
- Tests cover `src/lib` and the repository only; there are no component tests.
- UI work follows `DESIGN.md` (tokens, dark mode, components, voice). Keep it in sync with `src/index.css`; the Stitch project "MedFlow P6 Medical Assistant" mirrors it.
