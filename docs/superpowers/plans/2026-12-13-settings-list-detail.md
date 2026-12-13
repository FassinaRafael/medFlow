# Settings List → Detail Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reorganize "Ajustes e Gestão" into 6 categories shown as list → detail (mobile: two pages; `lg`: two columns).

**Architecture:** A pure module (`settingsSections.ts`) owns category ids, labels and row summaries. Each category's content becomes a component under `src/components/settings/`. `SettingsScreen` keeps the same props (plus `initialSection`) and only renders the list/detail shell.

**Tech Stack:** React 19, TypeScript, Tailwind 4 tokens, `motion/react` (`m.*`), Lucide, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-13-settings-list-detail-design.md`

## Global Constraints

- No emojis anywhere in the UI; category symbols are Lucide icons (`strokeWidth={1.75}`, `w-4 h-4`, inside the `w-9 h-9 rounded-md bg-primary-container text-primary` tile).
- UI copy pt-BR, sentence case; code/tests/commits English.
- No behavior change in any setting (sync, reminders, backup, reset confirmation, theme, tour, getting started).
- Tokens only (dark mode), `m.*` from `motion/react`, motion tokens from `src/lib/motion.ts`, reduced motion respected.
- Green gate: `npm test` and `npm run build`.

## Review Focus

- Opening a mobile detail and pressing back returns to the list, not out of Settings; back on the list closes Settings.
- Resizing across `lg` keeps the selected category (no blank detail on desktop when none was selected → falls back to `account`).
- Reset confirmation state does not leak between categories (leaving Dados cancels the pending confirm).
- Deep link from Today ("Abrir Ajustes" with no semester) lands on `schedule`.
- Account row summary reflects `syncState` changes (syncing / error / synced) and signed-out state.

Pure pieces are covered by tests in Task 1; the rest is checked in the browser in Task 4.

---

### Task 1: Category model and row summaries

**Files:**
- Create: `src/lib/settingsSections.ts`
- Test: `src/lib/__tests__/settingsSections.test.ts`

**Interfaces:**
- Produces:
  - `type SettingsSectionId = "account" | "schedule" | "reminders" | "appearance" | "help" | "data"`
  - `SETTINGS_SECTIONS: ReadonlyArray<{ id: SettingsSectionId; label: string }>` in the spec's order, labels: "Conta e nuvem", "Grade e locais", "Lembretes", "Aparência", "Ajuda", "Dados".
  - `DEFAULT_DESKTOP_SECTION: SettingsSectionId = "account"`
  - `summarizeSettingsSection(id, input: SettingsSummaryInput): string` where `SettingsSummaryInput = { email: string | null; syncStatus: CloudSyncStatus; semesterCount: number; locationCount: number; pushEnabled: boolean; themePreference: ThemePreference }`

- [ ] Tests (exact strings):
  - account signed out → `"Modo local, sem conta"`; signed in + `synced`/`idle` → `"Sincronizado"`; `syncing` → `"Sincronizando…"`; `error` → `"Erro ao sincronizar"`.
  - schedule `{2,3}` → `"2 períodos · 3 locais"`; `{1,1}` → `"1 período · 1 local"`; `{0,0}` → `"Nenhum período cadastrado"`.
  - reminders → `"Notificações ativas"` / `"Notificações desativadas"`.
  - appearance `light|dark|system` → `"Claro" | "Escuro" | "Sistema"`.
  - help → `"Tour e primeiros passos"`; data → `"Backup e reset"`.
  - `SETTINGS_SECTIONS.map(s => s.id)` equals the order above.
- [ ] Run, see fail; implement; run, see pass.
- [ ] Commit `feat: add settings categories and row summaries`.

### Task 2: Extract category content components

**Files:**
- Create: `src/components/settings/AccountSettings.tsx`, `ScheduleSettings.tsx`, `AppearanceSettings.tsx`, `HelpSettings.tsx`, `DataSettings.tsx`
- Modify: `src/screens/SettingsScreen.tsx` (move JSX out, no layout change yet)

**Interfaces:**
- Each component takes exactly the `SettingsScreen` props its JSX uses today; no new behavior.
- `DataSettings` = `BackupSettingsSection` + "Zona de perigo" block containing the current reset UI (owns `confirmClearAll` state, so unmounting cancels it).
- `ScheduleSettings` = import/share card + periods + locations.
- Reminders reuse `RemindersSettingsSection` as is.
- Section headings inside components become `h3`; the detail title (`h2`) comes from the shell.

- [ ] `npm run build` passes; app renders the same content.
- [ ] Commit `refactor: split settings content into category components`.

### Task 3: List/detail shell and deep link

**Files:**
- Create: `src/components/settings/SettingsCategoryList.tsx`
- Modify: `src/screens/SettingsScreen.tsx`, `src/App.tsx`

**Interfaces:**
- Consumes: Task 1 exports, Task 2 components.
- `SettingsCategoryList({ selected: SettingsSectionId | null; summaries: Record<SettingsSectionId, string>; email: string | null; onSelect(id) })` — account row first, larger, inside its own card; the other 5 in one grouped card with `divide-y divide-outline`. Row: icon tile + label (`body-medium`) + summary (`label-sm` secondary) + `ChevronRight` (hidden on `lg`). Selected row on `lg`: `SlidingPill layoutId="settings-nav-indicator"` + `aria-current="page"`.
- Icons: account `Cloud`, schedule `CalendarDays`, reminders `Bell`, appearance `Sun`/`Moon`/`Monitor` by preference, help `Compass`, data `HardDrive`.
- `SettingsScreen` new prop `initialSection?: SettingsSectionId`. State `selected: SettingsSectionId | null` initialized from it. Desktop detection via `matchMedia("(min-width: 1024px)")` hook; on `lg` with `null` → render `DEFAULT_DESKTOP_SECTION`.
- Mobile: `selected === null` → header (back closes Settings) + list; else header with back → `setSelected(null)` + detail. Transition `m.div` slide x ±16 with `FADE`/`FADE_EXIT`, `useReducedMotion` → opacity only.
- `lg`: grid `lg:grid-cols-[280px_minmax(0,1fr)] lg:h-screen lg:overflow-hidden`; list column `border-r border-outline overflow-y-auto` with title "Ajustes e Gestão"; detail column `overflow-y-auto`, content `max-w-[720px]`, `h2` = category label, focused (`tabIndex={-1}`) when selection changes. No back button on `lg`.
- App: `settingsInitialSection` state; `openSettings(section?)` sets it + overlay; Today's `onNavigateToSettings` → `openSettings("schedule")`; sidebar/tab bar → `openSettings()`; pass `key` so reopening resets selection.

- [ ] `npm test` + `npm run build` pass.
- [ ] Commit `feat: list-detail layout for settings with desktop two-pane view`.

### Task 4: Verify and document

- [ ] Run dev server; check 390px and 1194px, light and dark: list summaries, mobile back behavior, desktop default `account`, Today deep link, reset confirm cancels when leaving Dados, backup restore panel still works.
- [ ] `DESIGN.md`: add a "Ajustes (lista → detalhe)" entry under Components; `AGENTS.md` key-files row for `settingsSections.ts` + `components/settings/`.
- [ ] Commit `docs: document settings list-detail pattern`; push.
