import { addDays } from "./dateUtils";

/** Device-local state of post-practice debriefs: dismissed prompts and unsaved drafts. */
const DISMISSED_KEY = "medflow_debrief_dismissed_v1";
const DRAFTS_KEY = "medflow_debrief_draft_v1";
const KEEP_DAYS = 14;

export interface DebriefDraft {
  saw: string;
  did: string;
  research: string;
  dateKey: string;
}

/** Keys are `${classId}:${YYYY-MM-DD}`; anything older than 14 days is dropped. */
function isFresh(key: string, todayKey: string): boolean {
  const dateKey = key.slice(key.lastIndexOf(":") + 1);
  return dateKey >= addDays(todayKey, -KEEP_DAYS);
}

function readJson<T>(storageKey: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(storageKey);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(storageKey: string, value: unknown): void {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the prompt just shows again.
  }
}

export function readDismissedDebriefs(todayKey: string): string[] {
  const list = readJson<unknown>(DISMISSED_KEY, []);
  return Array.isArray(list)
    ? list.filter((k): k is string => typeof k === "string" && isFresh(k, todayKey))
    : [];
}

export function dismissDebrief(key: string, todayKey: string): string[] {
  const next = [...new Set([...readDismissedDebriefs(todayKey), key])];
  writeJson(DISMISSED_KEY, next);
  return next;
}

function readDrafts(todayKey: string): Record<string, DebriefDraft> {
  const all = readJson<Record<string, DebriefDraft>>(DRAFTS_KEY, {});
  return Object.fromEntries(
    Object.entries(all ?? {}).filter(([k]) => isFresh(k, todayKey)),
  );
}

export function readDebriefDraft(key: string, todayKey: string): DebriefDraft | null {
  return readDrafts(todayKey)[key] ?? null;
}

export function saveDebriefDraft(key: string, draft: DebriefDraft, todayKey: string): void {
  writeJson(DRAFTS_KEY, { ...readDrafts(todayKey), [key]: draft });
}

export function clearDebriefDraft(key: string, todayKey: string): void {
  const drafts = readDrafts(todayKey);
  delete drafts[key];
  writeJson(DRAFTS_KEY, drafts);
}
