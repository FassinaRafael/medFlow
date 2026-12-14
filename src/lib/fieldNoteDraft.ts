import { formatShortPtDate } from "./dateUtils";
import type { FieldNote, Subject } from "../types/domain";

/** Editable form of a field note. Empty strings stand for null ids. */
export interface FieldNoteDraft {
  title: string;
  content: string;
  tagsRaw: string;
  locationId: string;
  semesterId: string;
  subjectId: string;
  researchLater: boolean;
  /** YYYY-MM-DD; "" = none. */
  practiceDate: string;
}

export type FieldNotePayload = Omit<FieldNote, "id" | "createdAt">;

const RESEARCH_TAG = "pesquisar";

export function parseTags(raw: string, researchLater: boolean): string[] {
  const tags = raw
    .split(",")
    .map((t) => t.trim().replace(/^#/, "").toLowerCase())
    .filter((t, i, all) => t.length > 0 && all.indexOf(t) === i);
  if (!researchLater) return tags.filter((t) => t !== RESEARCH_TAG);
  return tags.includes(RESEARCH_TAG) ? tags : [...tags, RESEARCH_TAG];
}

export function reconcileSubjectForSemester(
  subjectId: string | null,
  semesterId: string,
  subjects: Subject[],
): string | null {
  if (!subjectId) return null;
  return subjects.some((s) => s.id === subjectId && s.semesterId === semesterId)
    ? subjectId
    : null;
}

/** Title to persist a draft with, or null when the draft holds nothing worth saving. */
export function resolveDraftTitle(
  title: string,
  content: string,
  fallbackDateKey: string,
): string | null {
  const clean = title.trim();
  if (clean.length >= 2) return clean;
  if (content.trim().length > 0) return `Anotação de ${formatShortPtDate(fallbackDateKey)}`;
  return null;
}

export function draftFromNote(note: FieldNote): FieldNoteDraft {
  return {
    title: note.title,
    content: note.content,
    tagsRaw: note.tags.join(", "),
    locationId: note.locationId ?? "",
    semesterId: note.semesterId,
    subjectId: note.subjectId ?? "",
    researchLater: note.researchLater,
    practiceDate: note.practiceDate ?? "",
  };
}

export function buildNotePayload(
  draft: FieldNoteDraft,
  title: string,
  subjects: Subject[],
): FieldNotePayload {
  return {
    semesterId: draft.semesterId,
    subjectId: reconcileSubjectForSemester(draft.subjectId || null, draft.semesterId, subjects),
    locationId: draft.locationId || null,
    title,
    content: draft.content,
    tags: parseTags(draft.tagsRaw, draft.researchLater),
    researchLater: draft.researchLater,
    practiceDate: draft.practiceDate || null,
    // Any saved edit completes a quick capture.
    needsReview: false,
  };
}

export function isDraftUnchanged(note: FieldNote, payload: FieldNotePayload): boolean {
  return (
    payload.title === note.title &&
    payload.content === note.content &&
    payload.locationId === note.locationId &&
    payload.semesterId === note.semesterId &&
    payload.subjectId === note.subjectId &&
    payload.researchLater === note.researchLater &&
    (payload.practiceDate ?? null) === (note.practiceDate ?? null) &&
    (payload.needsReview ?? false) === (note.needsReview ?? false) &&
    payload.tags.length === note.tags.length &&
    payload.tags.every((t, i) => t === note.tags[i])
  );
}

/**
 * Title for an autosave. A saved note never loses its title to a half-typed one: while the
 * typed title is under 2 chars the previous title is kept, so content edits still save.
 */
export function resolveCommitTitle(
  typedTitle: string,
  content: string,
  current: FieldNote | null,
  fallbackDateKey: string,
): string | null {
  if (!current) return resolveDraftTitle(typedTitle, content, fallbackDateKey);
  const clean = typedTitle.trim();
  return clean.length >= 2 ? clean : current.title;
}

/**
 * Three-way merge of an outside change (e.g. "Virar tema" clearing #pesquisar) into the
 * editor draft: fields the user left as last saved take the incoming value; edited ones win.
 */
export function mergeExternalNoteChange(
  draft: FieldNoteDraft,
  lastSaved: FieldNoteDraft,
  incoming: FieldNote,
): FieldNoteDraft {
  const next = draftFromNote(incoming);
  const merged = { ...draft };
  for (const key of Object.keys(next) as Array<keyof FieldNoteDraft>) {
    if (draft[key] === lastSaved[key]) {
      (merged as Record<keyof FieldNoteDraft, unknown>)[key] = next[key];
    }
  }
  return merged;
}
