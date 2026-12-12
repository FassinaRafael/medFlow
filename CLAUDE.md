# MedFlow — Claude Code Guide

Local-first PWA for medical students: fortnightly class schedule (Week A/B), free-window planner with focus timer, attendance, exam prep, spaced reviews (D+1/D+7/D+15) and clinical field notes. Optional Supabase sync. Deployed on Vercel. Product overview: `README.md`.

Workspace rules from `../../AGENTS.md` / `../../CLAUDE.md` apply (English code & commits, Portuguese chat, auto commit + push on green). This file only adds project specifics.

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
| Dexie schema (versions 1–3) | `src/db/medflowDb.ts` |
| CRUD + sync enqueue | `src/db/repository.ts` |
| Sync, outbox, snapshot mapping (camelCase ↔ snake_case) | `src/lib/cloudSync.ts` |
| Week A/B parity, day timeline | `src/lib/scheduleEngine.ts` |
| Free windows, time-grid, occupancy | `src/lib/freeWindowEngine.ts` |
| Spaced reviews, exam urgency | `src/lib/studyEngine.ts` |
| Monthly calendar, exam prep suggestions | `src/lib/examPrepEngine.ts` |
| Weekly progress, focus goal | `src/lib/progressEngine.ts` |
| Attendance stats | `src/lib/attendanceEngine.ts` |
| AI import prompt + pipe/JSON parser, sharing | `src/lib/scheduleImporter.ts` |
| Silent logging → `app_logs` | `src/lib/appLogger.ts` |
| Theme (light/dark/system) | `src/lib/theme.ts` + `:root.dark` in `src/index.css` |
| Demo seed (P6 A) | `src/data/seedData.ts` |
| Postgres DDL + RLS | `supabase/schema.sql` |

## Adding a new persisted field or entity (checklist)

1. Type + Zod schema in `src/types/domain.ts`.
2. Dexie: add a **new** `this.version(N+1)` in `medflowDb.ts` (never edit past versions).
3. `supabase/schema.sql`: append `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` / new table + RLS policy (`FOR ALL TO authenticated USING ((select auth.uid()) = user_id)`).
4. `cloudSync.ts`: snapshot read/replace, push/pull mappers, outbox operation type, `cloudMutations`.
5. `repository.ts`: mutation + `queueCloudOperation`.
6. Tests: engine logic + repository round-trip (`repository.test.ts`) + mapping (`cloudSync.test.ts`).
7. Remind the user to run the new SQL in the Supabase SQL Editor — it is not applied automatically.

## Conventions & gotchas

- **UI copy is pt-BR**; code, identifiers, tests and commits are English.
- Dates: `YYYY-MM-DD` "date keys" and `HH:mm` strings. Use `src/lib/dateUtils.ts` (`toDateKey`, `addDays`, `diffCalendarDays`, `timeToMinutes`) — they work in the device's local time. Avoid raw `Date` math and UTC conversions (`toISOString().slice(0,10)` shifts the day in UTC−3 evenings).
- `DayOfWeek` is `1..5` (Mon–Fri); `ClassFrequency` `weekly | week_a | week_b`.
- Styling: Tailwind 4 with tokens in `@theme` (`src/index.css`): `primary`, `surface*`, `on-surface*`, `outline`, `theory`, `practice`, `warning`, `error`. Use tokens, not raw palette colors, so dark mode keeps working (dark overrides live in `:root.dark`).
- `schema.sql` is not fully re-runnable: `CREATE POLICY` has no `IF NOT EXISTS`. Write additive migrations with `DROP POLICY IF EXISTS` before `CREATE POLICY`.
- localStorage keys are prefixed `medflow_` and suffixed `_v1` (onboarding, selected semester, parity overrides, focus goal, theme, sync outbox, banners).
- PWA uses `autoUpdate` + `skipWaiting`; Vercel serves `/sw.js` with no cache.
- `src/lib/appLogger.ts` must stay silent: never throw, sanitize payloads, no PII.
- Large files (>1000 lines): `TodayScreen.tsx`, `ImportScheduleScreen.tsx`, `App.tsx`, `FreeWindowPlannerSheet.tsx`, `cloudSync.ts`, `repository.ts`. Prefer extracting new code into separate components/modules instead of growing them.
- Tests cover `src/lib` and the repository only; there are no component tests.
- UI work follows `DESIGN.md` (tokens, dark mode, components, voice). Keep it in sync with `src/index.css`; the Stitch project "MedFlow P6 Medical Assistant" mirrors it.
