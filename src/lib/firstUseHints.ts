/**
 * First-use hints: small inline cards that explain a feature the first time
 * the user meets it. Seen ids are device-local (localStorage), never synced.
 * Rules and copy: DESIGN.md → Onboarding, plan in docs/superpowers/plans.
 */

export const FIRST_USE_HINTS_STORAGE_KEY = "medflow_first_use_hints_v1";

export const FIRST_USE_HINT_IDS = [
  "grade_class_tap",
  "today_free_window",
  "focus_floating_bar",
  "global_search",
] as const;

export type FirstUseHintId = (typeof FIRST_USE_HINT_IDS)[number];

/** Screen hints yield to overlay hints (the floating focus bar). */
export type FirstUseHintLayer = "screen" | "overlay";

/** Notes + topics needed before the search hint is worth showing. */
export const SEARCH_HINT_MIN_ITEMS = 8;

const KNOWN_IDS = new Set<string>(FIRST_USE_HINT_IDS);

export function isFirstUseHintId(value: unknown): value is FirstUseHintId {
  return typeof value === "string" && KNOWN_IDS.has(value);
}

/** Reads the stored list, dropping unknown ids and anything malformed. */
export function parseSeenHints(raw: string | null): Set<FirstUseHintId> {
  if (!raw) return new Set();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter(isFirstUseHintId));
  } catch {
    return new Set();
  }
}

export function serializeSeenHints(seen: ReadonlySet<FirstUseHintId>): string {
  return JSON.stringify(FIRST_USE_HINT_IDS.filter((id) => seen.has(id)));
}

export interface ShouldShowHintInput {
  id: FirstUseHintId;
  /** Screen-specific condition (e.g. the day has a free window). */
  when: boolean;
  layer: FirstUseHintLayer;
  seen: ReadonlySet<FirstUseHintId>;
  /** True while the welcome tour (or anything that owns the screen) is open. */
  suppressed: boolean;
  /** True while an overlay hint is on screen, so screen hints wait. */
  overlayHintActive: boolean;
}

export function shouldShowHint({
  id,
  when,
  layer,
  seen,
  suppressed,
  overlayHintActive,
}: ShouldShowHintInput): boolean {
  if (!when || suppressed || seen.has(id)) return false;
  if (layer === "screen" && overlayHintActive) return false;
  return true;
}
