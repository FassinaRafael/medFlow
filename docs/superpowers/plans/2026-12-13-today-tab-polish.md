# Today Tab Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the Today tab bugs and make each alert appear once, in the right place, without adding visual noise.

**Architecture:** New rules live in two pure modules under `src/lib/` (tested with Vitest); `TodayDigestBanner`, `TodayScreen` and `App.tsx` consume them. `reminderEngine.ts` is **not** touched (keeps the Edge Function bundle fresh). The duplicated free-window card is extracted from `TodayScreen.tsx`.

**Tech Stack:** Vite + React + TS, Tailwind 4 tokens, motion/react, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-13-today-tab-polish-design.md`

## Global Constraints

- UI copy pt-BR; code, tests, commits English (Conventional Commits, footer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`).
- Do not edit `reminderEngine.ts`, `digestScheduler.ts`, `serverDigest.ts`, `studyEngine.ts` (digest bundle).
- Tokens only (no raw palette colors); animation via `m.*` and `src/lib/motion.ts`.
- localStorage keys `medflow_*_v1`.
- Green gate per task: `npm test` and `npm run build`.
- Push notification and app icon badge keep using the full `dailyDigest` (overdue reviews included).

## Review Focus

- Dismissed banner, then the user completes an overdue review or marks a presence → banner must stay hidden (Task 1 test `stays dismissed when nothing got worse`).
- Dismissed banner, next day → banner shows again (Task 1 test `expires on a new day`).
- Corrupt/legacy value in the dismissal key (old signature string) → treated as not dismissed, no crash (Task 1 test `parse rejects legacy signature`).
- Planner opened from the empty state at 23:30 → window must not run past 23:45 nor start before now (Task 2 test `clamps late evening`).
- App resumed the next morning without reload → date, reviews and digest refresh (Task 3, manual check: `useNow` ticks on `visibilitychange`).

---

### Task 1: Digest dismissal rule

**Files:**
- Create: `src/lib/digestDismissal.ts`
- Test: `src/lib/__tests__/digestDismissal.test.ts`
- Modify: `src/lib/notificationSupport.ts` (key constant only)

**Interfaces:**
- Consumes: `DigestItem` type from `reminderEngine.ts` (import type only).
- Produces:
  - `type TodayAlertItem = Exclude<DigestItem, { kind: "overdueReviews" }>`
  - `selectTodayAlertItems(items: DigestItem[]): TodayAlertItem[]` — drops `overdueReviews`, keeps order.
  - `interface DigestDismissal { dateKey: string; severities: Record<string, number> }`
  - `buildDigestDismissal(items: TodayAlertItem[], todayKey: string): DigestDismissal`
  - `isDigestDismissed(items: TodayAlertItem[], dismissal: DigestDismissal | null, todayKey: string): boolean`
  - `parseDigestDismissal(raw: string | null): DigestDismissal | null` / `serializeDigestDismissal(d: DigestDismissal): string`
- Identity / severity per item: exam → `exam:<examId>`, severity `EXAM_ALERT_WINDOW_DAYS - daysLeft`; absences → `abs:<subjectId>`, severity `absences`.
- `DIGEST_DISMISS_KEY` becomes `"medflow_today_alerts_dismissed_v1"` (old signature values are simply ignored); `read/writeDismissedDigestSignature` keep their raw string API; update the existing test's sample value only if it asserts the key.

- [ ] **Step 1: Write failing tests** in `digestDismissal.test.ts`:
  - `selectTodayAlertItems drops overdue reviews` — input [exam, overdueReviews, absences] → [exam, absences].
  - `not dismissed without a stored dismissal` → `isDigestDismissed(items, null, "2026-12-13") === false`.
  - `stays dismissed when nothing got worse` — dismiss [exam daysLeft 3, abs absences 2]; same items → true; absences item removed → true.
  - `shows again when an item is new or worse` — new exam id → false; absences 3 (was 2) → false.
  - `expires on a new day` — dismissal dateKey `2026-12-13`, todayKey `2026-12-14` → false.
  - `parse rejects legacy signature` — `parseDigestDismissal("2026-08-17|rev:2") === null`; `parseDigestDismissal(null) === null`; round-trip of `serializeDigestDismissal` equals input.
  - `nothing to show counts as dismissed` — `isDigestDismissed([], d, today) === true` (nothing to show).
- [ ] **Step 2:** `npx vitest run src/lib/__tests__/digestDismissal.test.ts` → FAIL (module missing).
- [ ] **Step 3:** Implement the module (parse with `JSON.parse` in try/catch + shape check, no Zod needed).
- [ ] **Step 4:** Same command → PASS; then `npm test`.
- [ ] **Step 5:** Commit `feat: keep today alerts dismissed until something new or worse shows up` (files of this task only; banner wiring is Task 4).

### Task 2: Today screen rules

**Files:**
- Create: `src/lib/todayScreenEngine.ts`
- Test: `src/lib/__tests__/todayScreenEngine.test.ts`

**Interfaces:**
- Produces:
  - `type TodayGuideBanner = "demo" | "gettingStarted" | "localMode" | null`
  - `pickGuideBanner(input: { isDemo: boolean; showGettingStarted: boolean; showLocalMode: boolean }): TodayGuideBanner` — priority demo → gettingStarted → localMode.
  - `shouldShowAbsenceAllowance(statusVariant: "neutral" | "warning" | "error", attendance: "present" | "absent" | null): boolean` — true only for warning/error (marked attendance is shown by its own chip, so the allowance chip is not needed for neutral).
  - `suggestPlannerWindow(currentMinutes: number): { startTime: string; endTime: string }` — start = next quarter hour (`Math.ceil(m/15)*15`), at least `08:00` and at most `23:15`; end = `min(start + 120, 23:45)`.
  - `isTimelineBlockPast(endTime: string, currentMinutes: number, isToday: boolean): boolean` — `isToday && timeToMinutes(endTime) <= currentMinutes`.
  - `describeReviewCounts(pending: number, overdue: number): string` — `0` → `"Nada para revisar hoje"`; otherwise `"N para hoje"` plus `" · M atrasada(s)"` when `overdue > 0` (singular/plural: `1 atrasada`, `2 atrasadas`).
- Type `shouldShowAbsenceAllowance`'s first param with against `attendanceEngine.ts` (`SubjectAttendanceStats["statusVariant"]`) and use that type.

- [ ] **Step 1: Write failing tests:**
  - `pickGuideBanner` — all true → `"demo"`; only gettingStarted+localMode → `"gettingStarted"`; only localMode → `"localMode"`; none → `null`.
  - `shouldShowAbsenceAllowance` — neutral/null → false; neutral/"present" → false; warning/null → true; error/"absent" → true.
  - `suggestPlannerWindow` — `7*60` → `08:00–10:00`; `14*60+5` → `14:15–16:15`; `22*60+50` → `23:00–23:45`; `23*60+40` (clamps late evening) → `23:15–23:45`.
  - `isTimelineBlockPast` — `"10:00"`, 600, true → true; `"10:01"`, 600, true → false; `"10:00"`, 900, false → false.
  - `describeReviewCounts` — (0,0) `"Nada para revisar hoje"`; (3,0) `"3 para hoje"`; (3,1) `"3 para hoje · 1 atrasada"`; (5,2) `"5 para hoje · 2 atrasadas"`.
- [ ] **Step 2:** run the file → FAIL.
- [ ] **Step 3:** Implement using `timeToMinutes`/`minutesToTime` from `dateUtils.ts`.
- [ ] **Step 4:** run → PASS; `npm test`.
- [ ] **Step 5:** Commit `feat: add pure rules for the today screen`.

### Task 3: App wiring (fresh date, redistribute, local-mode dismissal)

**Files:**
- Modify: `src/App.tsx`, `src/screens/TodayScreen.tsx` (props only)

**Interfaces:**
- `TodayScreenProps` gains `now: Date` and `onRedistributeOverdueReviews?: () => Promise<void>`; loses `syncState`.
- `App.tsx`: replace `const now = new Date()` (line ~293) with `const now = useNow();` — check every use of `now` in App still makes sense (handlers that need the exact instant, e.g. `handleScheduleReviewInWindow`, keep their own `new Date()`).
- Pass `now`, `onRedistributeOverdueReviews={handleRedistributeOverdueReviews}` to `TodayScreen`.
- `TodayScreen`: `SYNC_BANNER_DISMISSED_KEY` read/write moves from `sessionStorage` to `localStorage` (same key).

- [ ] **Step 1:** Make the changes; TodayScreen uses `now` prop instead of `new Date()`.
- [ ] **Step 2:** `npm run build` → PASS; `npm test` → PASS.
- [ ] **Step 3:** Commit `fix: refresh the today screen when the day changes while the app stays open`.

### Task 4: Alert banners

**Files:**
- Modify: `src/components/TodayDigestBanner.tsx`, `src/screens/TodayScreen.tsx`

**Interfaces:**
- Consumes Task 1 (`selectTodayAlertItems`, `isDigestDismissed`, `buildDigestDismissal`, `parse/serializeDigestDismissal`, raw storage helpers) and Task 2 (`pickGuideBanner`).

- [ ] **Step 1:** `TodayDigestBanner` shows `selectTodayAlertItems(digest.items)`, all of them (remove `MAX_VISIBLE_ITEMS` and the "Ver mais … em Estudos" button); visibility = items non-empty and `!isDigestDismissed(...)`; dismiss writes `serializeDigestDismissal(buildDigestDismissal(items, todayKey))`. Needs `todayKey` prop. Drop the `BellRing`/overdue branch from `ItemIcon`/`itemReactKey`.
- [ ] **Step 2:** `TodayScreen` renders at most one guide banner via `pickGuideBanner({ isDemo, showGettingStarted: gettingStartedSlot !== null, showLocalMode: !user && !syncBannerDismissed })`. "Atenção hoje" is independent and stays.
- [ ] **Step 3:** `npm run build`, `npm test` → PASS.
- [ ] **Step 4:** Commit `feat: show one guide banner at a time and keep overdue reviews out of today alerts`.

### Task 5: Today screen layout

**Files:**
- Create: `src/components/today/FreeWindowCard.tsx`
- Modify: `src/screens/TodayScreen.tsx`

**Interfaces:**
- `FreeWindowCard` props: `{ variant: "mobile" | "desktop"; startTime; endTime; durationMinutes; label: string; plannedBlocks: FreeWindowBlock[]; freeMinutes: number; dateKey: string; isReadOnly: boolean; isPast: boolean; onOpenPlanner: () => void; onToggleBlock: (blockId: string) => void }` — renders the time column + card exactly as today for each variant (mobile: stacked times, "livres"; desktop: range + duration, "livres restantes").
- Consumes Task 2 (`shouldShowAbsenceAllowance`, `suggestPlannerWindow`, `isTimelineBlockPast`, `describeReviewCounts`) and `countOverdueReviews(reviews, todayKey)` from `overdueReviewsEngine.ts`, `OverdueReviewsCallout`.

- [ ] **Step 1: Extract** `FreeWindowCard` and use it in both timelines (no visual change yet). Build → PASS.
- [ ] **Step 2: Past blocks:** class and free-window rows with `isTimelineBlockPast(block.endTime, currentMinutes, timelineDateKey === todayKey)` get `opacity-60` on the whole row.
- [ ] **Step 3: Absence chip:** `renderAttendanceBadges` uses `shouldShowAbsenceAllowance` for the allowance chip; present/absent chips unchanged.
- [ ] **Step 4: Mobile hero buttons:** with `mapsUrl` → "Abrir no Maps" + "Checklist (x/y)" (secondary opens detail); without → one full-width primary button opening the detail: `"Detalhes e checklist (x/y)"` when `nextChecklistTotal > 0`, else `"Ver detalhes"`. With maps but no checklist items → secondary reads `"Ver detalhes"`.
- [ ] **Step 5: Empty timeline:** copy `"Nenhuma aula neste dia."` on both sizes; button `"Planejar janela"` opens the planner with `suggestPlannerWindow(currentMinutes)` (on a previewed Monday use `08:00–10:00`, i.e. `suggestPlannerWindow(0)`), `shiftLabel: inferShiftLabel(start)`, `initialMode: "focus"` on mobile only (as today).
- [ ] **Step 6: Reviews card:** compute `overdueCount = countOverdueReviews(dueReviews, todayKey)`. Mobile card: neutral styling (`bg-surface-card`, icon `text-on-surface-secondary`) when `pendingReviewsCount === 0`, warning styling otherwise; text `describeReviewCounts(pendingReviewsCount, overdueCount)`. Desktop card header count uses the same string and the same neutral/warning switch. When `overdueCount >= 2 && onRedistributeOverdueReviews && !isReadOnly`, render `OverdueReviewsCallout` right below the card (mobile) / inside the card above the list (desktop).
- [ ] **Step 7: Desktop no next practice:** card without practice accent bar / practice classes (`bg-surface-card border border-outline`).
- [ ] **Step 8:** `npm run build`, `npm test` → PASS. Commit `feat: polish the today screen timeline, practice card and reviews card`.

### Task 6: Browser check and docs

- [ ] **Step 1:** `npm run dev`; check at 390px and 1194px, light and dark: demo banner alone (no local-mode banner); "Atenção hoje" without overdue item and stays dismissed after completing a review; reviews card neutral at 0 and with "Reorganizar atrasadas" at ≥2 overdue; past blocks dimmed; hero buttons; empty-state planner times.
- [ ] **Step 2:** `DESIGN.md`: add a short "Today alerts" rule (one guide banner at a time; alert color only when there is something to do; absence allowance only in alert). `AGENTS.md` key files: add `digestDismissal.ts` and `todayScreenEngine.ts`.
- [ ] **Step 3:** green gate, commit `docs: document today alert rules`, push.
