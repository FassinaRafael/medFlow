# First-use hints — plan

**Goal:** teach the few things the app does not explain by itself, at the moment the user meets them, instead of growing the welcome tour. Research behind it: `work/research/reports/Onboarding de apps de estudo.md` (NN/g: upfront tutorials add no task success; Apple HIG: contextual tips; user-triggered help beats auto tours).

**Not doing:** a step-by-step "spotlight" tour that points at elements in sequence. It breaks whenever a layout changes (mobile vs desktop, sheets, tabs) and there are no component tests to catch it.

## Rules

- A hint is an **inline card in the page flow**, next to what it explains, with a small caret pointing at it. No floating popovers, no positioning math.
- **One hint visible at a time.** Screens are separate tabs, so each screen shows at most one; the floating focus bar hint has priority and hides screen hints while it shows.
- **Shown once per device.** Dismissed by "Entendi" **or** automatically when the user does the thing (opens a class, opens the planner, opens search, expands the focus bar).
- **Never while the welcome tour is open.** Demo data is fine (hints help there too).
- Stored in localStorage `medflow_first_use_hints_v1` (array of hint ids), like the other device-local prefs. Not synced, not in backup.
- Ajustes → Ajuda → **"Rever dicas"** clears the list.
- Motion: enter `opacity 0 → 1` + `y 4 → 0` with `FADE`, exit `FADE_EXIT` (`AnimatePresence`). No loops, no pulse.

## Hints (pt-BR copy)

| id | Where | When | Seen when |
| :--- | :--- | :--- | :--- |
| `grade_class_tap` | Grade, above the grid / day list | the viewed week has classes | class detail sheet opens |
| `today_free_window` | Hoje, above the first free-window card of the timeline | the day has a free window and the semester is editable | free-window planner opens |
| `focus_floating_bar` | inside the floating focus bar (top strip) | bar is visible | user expands the bar back to focus mode |
| `global_search` | Estudos and Prática, top of the list | semester has ≥ 8 notes + topics combined | search opens (button or `Ctrl+K`) |

Copy:

- `grade_class_tap` — "Toque numa aula para marcar presença ou falta, ver o local e o checklist da prática."
- `today_free_window` — "Este é um intervalo livre entre aulas. Toque em Planejar para encaixar o que estudar e iniciar o foco."
- `focus_floating_bar` — "O foco continua contando enquanto você usa o app. Toque no relógio para voltar ao modo foco."
- `global_search` — "Procurando algo? A busca acha anotações, temas, provas e aulas de uma vez." + desktop shortcut label.

## Phases

1. **Foundation** — `src/lib/firstUseHints.ts` (ids, parse/serialize, `shouldShowHint`) + tests; `useFirstUseHintsState` + context (`src/lib/firstUseHintsContext.tsx`); `FirstUseHint` component.
2. **Wiring** — provider in `App.tsx` (suppressed while the tour is open), auto-mark effects, hints in Grade, Hoje, FloatingFocusBar, Estudos/Prática; "Rever dicas" in `HelpSettings`.
3. **Docs + check** — `DESIGN.md` (Motion/Onboarding), `AGENTS.md` key-files row; `npm test`, `npm run build`, browser check at 390px and desktop.
