import {
  addDays,
  diffCalendarDays,
  formatShortPtDate,
  getIsoWeekday,
  parseDateKey,
  timeToMinutes,
  toDateKey,
} from "./dateUtils";
import { findNextPractice, getClassesForDay } from "./scheduleEngine";
import type { ClassSession, DayOfWeek, FieldNote, WeekParity } from "../types/domain";

export interface FeaturedPractice {
  classSession: ClassSession;
  dateKey: string;
  isToday: boolean;
  status: "upcoming" | "ongoing" | "ended";
}

export interface PracticeNoteFilters {
  semesterId: string | "all";
  locationId: string | "all";
  query: string;
}

export interface PracticeDayGroup {
  key: string;
  dateKey: string;
  locationId: string | null;
  label: string;
  notes: FieldNote[];
}

const WEEKDAY_ABBR = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;

function weekdayAbbr(dateKey: string): string {
  return WEEKDAY_ABBR[parseDateKey(dateKey).getDay()] ?? "";
}

/**
 * Practice to feature on the Practice tab: today's practice (ongoing, else the next one
 * still to start, else the last one that ended — kept until midnight so the user can
 * annotate it the same day), otherwise the next practice on a later day.
 */
export function selectFeaturedPractice(
  classes: ClassSession[],
  now: Date,
  weekParity: WeekParity,
): FeaturedPractice | null {
  const practices = classes.filter((c) => c.classType === "practice");
  if (practices.length === 0) return null;

  const todayKey = toDateKey(now);
  const isoWeekday = getIsoWeekday(now);
  const minutes = now.getHours() * 60 + now.getMinutes();

  if (isoWeekday <= 5) {
    const today = getClassesForDay(practices, isoWeekday as DayOfWeek, weekParity);
    const ongoing = today.find(
      (c) => timeToMinutes(c.startTime) <= minutes && minutes < timeToMinutes(c.endTime),
    );
    const upcoming = today.find((c) => timeToMinutes(c.startTime) > minutes);
    const ended = today.filter((c) => timeToMinutes(c.endTime) <= minutes).at(-1);
    const pick = ongoing
      ? { classSession: ongoing, status: "ongoing" as const }
      : upcoming
        ? { classSession: upcoming, status: "upcoming" as const }
        : ended
          ? { classSession: ended, status: "ended" as const }
          : null;
    if (pick) return { ...pick, dateKey: todayKey, isToday: true };
  }

  const next = findNextPractice(practices, isoWeekday, isoWeekday > 5 ? 0 : minutes, weekParity);
  if (!next) return null;
  return {
    classSession: next.classSession,
    dateKey: addDays(todayKey, next.daysAhead),
    isToday: next.isToday,
    status: "upcoming",
  };
}

export function formatPracticeWhen(featured: FeaturedPractice, now: Date): string {
  const { startTime, endTime } = featured.classSession;
  const range = `${startTime}–${endTime}`;
  if (featured.status === "ongoing") return `Agora · até ${endTime}`;
  if (featured.status === "ended") return "Hoje, encerrada";
  if (featured.isToday) return `Hoje · ${range}`;
  if (diffCalendarDays(toDateKey(now), featured.dateKey) === 1) return `Amanhã · ${range}`;
  return `${weekdayAbbr(featured.dateKey)}, ${formatShortPtDate(featured.dateKey)} · ${range}`;
}

export function isResearchPending(note: FieldNote): boolean {
  return note.researchLater || note.tags.includes("pesquisar");
}

function byNewest(a: FieldNote, b: FieldNote): number {
  return b.createdAt.localeCompare(a.createdAt);
}

export function filterPracticeNotes(
  notes: FieldNote[],
  filters: PracticeNoteFilters,
  locationNames: Map<string, string> = new Map(),
): FieldNote[] {
  const q = filters.query.trim().toLowerCase();
  return notes
    .filter((note) => {
      if (filters.semesterId !== "all" && note.semesterId !== filters.semesterId) return false;
      if (filters.locationId !== "all" && note.locationId !== filters.locationId) return false;
      if (!q) return true;
      const locName = (note.locationId ? locationNames.get(note.locationId) : "") ?? "";
      return (
        note.title.toLowerCase().includes(q) ||
        note.content.toLowerCase().includes(q) ||
        locName.toLowerCase().includes(q) ||
        note.tags.some((t) => t.toLowerCase().includes(q))
      );
    })
    .sort(byNewest);
}

/** Day a note belongs to in the diary: its practice day, else the local day it was written. */
export function noteDayKey(note: FieldNote): string {
  if (note.practiceDate) return note.practiceDate;
  const parsed = new Date(note.createdAt);
  return Number.isNaN(parsed.getTime()) ? note.createdAt.slice(0, 10) : toDateKey(parsed);
}

export function isNeedsReview(note: FieldNote): boolean {
  return note.needsReview === true;
}

export function debriefKey(classId: string, dateKey: string): string {
  return `${classId}:${dateKey}`;
}

/** Tag of the summary note a debrief creates ("O que eu vi" / "O que eu fiz"). */
export const DEBRIEF_SUMMARY_TAG = "pratica";

/**
 * Practice to invite a debrief for: today's practice once it ended, unless the user dismissed
 * it (saving a debrief also dismisses it) or a summary note for that practice already exists.
 * Quick captures taken in a break don't count.
 */
export function selectDebriefPrompt(
  featured: FeaturedPractice | null,
  notes: FieldNote[],
  dismissed: string[],
): FeaturedPractice | null {
  if (!featured || featured.status !== "ended") return null;
  if (dismissed.includes(debriefKey(featured.classSession.id, featured.dateKey))) return null;
  const done = notes.some(
    (n) =>
      n.practiceDate === featured.dateKey &&
      n.locationId === featured.classSession.locationId &&
      n.tags.includes(DEBRIEF_SUMMARY_TAG),
  );
  return done ? null : featured;
}

export function groupNotesByPracticeDay(
  notes: FieldNote[],
  locationNames: Map<string, string>,
): PracticeDayGroup[] {
  const groups = new Map<string, PracticeDayGroup>();
  for (const note of notes) {
    const dateKey = noteDayKey(note);
    const locationName = note.locationId ? locationNames.get(note.locationId) : undefined;
    const locationId = locationName ? note.locationId : null;
    const key = `${dateKey}|${locationId ?? "none"}`;
    const group = groups.get(key) ?? { key, dateKey, locationId, label: "", notes: [] };
    group.notes.push(note);
    groups.set(key, group);
  }

  return [...groups.values()]
    .map((group) => {
      const place = group.locationId ? locationNames.get(group.locationId) : "Sem local";
      const count = group.notes.length === 1 ? "1 nota" : `${group.notes.length} notas`;
      return {
        ...group,
        notes: group.notes.slice().sort(byNewest),
        label: `${weekdayAbbr(group.dateKey)}, ${formatShortPtDate(group.dateKey)} · ${place} · ${count}`,
      };
    })
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey) || a.label.localeCompare(b.label));
}

export interface ActiveNoteInput {
  noteId: string | null;
  isDraft: boolean;
  notes: FieldNote[];
  filteredNotes: FieldNote[];
  /** Note just created from a draft, until the live query includes it. */
  recentlyCreated: FieldNote | null;
}

/**
 * Note shown in the desktop editor. An explicit selection stays put even if a filter or an
 * edit hides it from the list (no jump mid-typing); a deleted one falls back to the list.
 */
export function resolveActiveNote(input: ActiveNoteInput): {
  note: FieldNote | null;
  explicit: boolean;
} {
  if (input.isDraft) return { note: null, explicit: false };
  if (input.noteId) {
    const found =
      input.notes.find((n) => n.id === input.noteId) ??
      (input.recentlyCreated?.id === input.noteId ? input.recentlyCreated : undefined);
    if (found) return { note: found, explicit: true };
  }
  return { note: input.filteredNotes[0] ?? null, explicit: false };
}
