import type { Semester } from "../types/domain";

/**
 * Seed (demo) semesters are recognised by their fixed `createdAt` + `code`.
 * Ids are not reliable: `resetToSeed` and the first cloud sync remap the
 * legacy seed ids to UUIDs. Keep in sync with `src/data/seedData.ts`
 * (a unit test guards this).
 */
const DEMO_SEMESTER_SIGNATURES: ReadonlyArray<{ code: string; createdAt: string }> = [
  { code: "P6", createdAt: "2026-08-01T08:00:00.000Z" },
  { code: "P5", createdAt: "2026-02-01T08:00:00.000Z" },
];

export function isDemoSemester(semester: Pick<Semester, "code" | "createdAt"> | null | undefined): boolean {
  if (!semester) return false;
  return DEMO_SEMESTER_SIGNATURES.some(
    (sig) => sig.code === semester.code && sig.createdAt === semester.createdAt,
  );
}

/** True when the user has at least one semester that is not demo data. */
export function hasOwnSchedule(semesters: ReadonlyArray<Pick<Semester, "code" | "createdAt">>): boolean {
  return semesters.some((s) => !isDemoSemester(s));
}

export interface OnboardingAutoOpenInput {
  completed: boolean;
  isSignedIn: boolean;
  semesters: ReadonlyArray<Pick<Semester, "code" | "createdAt">>;
}

/**
 * Decides whether the welcome tour opens on launch. A signed-in user who
 * already has their own schedule (e.g. a new device) skips it.
 */
export function shouldAutoOpenOnboarding({
  completed,
  isSignedIn,
  semesters,
}: OnboardingAutoOpenInput): boolean {
  if (completed) return false;
  if (isSignedIn && hasOwnSchedule(semesters)) return false;
  return true;
}

export type GettingStartedStepId =
  | "own_schedule"
  | "week_parity"
  | "first_exam"
  | "first_study_window";

export interface GettingStartedStep {
  id: GettingStartedStepId;
  done: boolean;
}

export interface GettingStartedInput {
  semesters: ReadonlyArray<Pick<Semester, "id" | "code" | "createdAt">>;
  exams: ReadonlyArray<{ semesterId: string }>;
  freeWindowBlocks: ReadonlyArray<{ semesterId: string }>;
  /** The user confirmed (or corrected) which week is A/B. */
  parityConfirmed: boolean;
}

export interface GettingStartedProgress {
  steps: GettingStartedStep[];
  doneCount: number;
  total: number;
  allDone: boolean;
}

/**
 * "Primeiros passos" checklist. Only the user's own periods count: the demo
 * seed ships with exams, so they must not tick the list.
 */
export function computeGettingStarted({
  semesters,
  exams,
  freeWindowBlocks,
  parityConfirmed,
}: GettingStartedInput): GettingStartedProgress {
  const ownIds = new Set(semesters.filter((s) => !isDemoSemester(s)).map((s) => s.id));
  const steps: GettingStartedStep[] = [
    { id: "own_schedule", done: ownIds.size > 0 },
    { id: "week_parity", done: parityConfirmed },
    { id: "first_exam", done: exams.some((e) => ownIds.has(e.semesterId)) },
    { id: "first_study_window", done: freeWindowBlocks.some((b) => ownIds.has(b.semesterId)) },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  return { steps, doneCount, total: steps.length, allDone: doneCount === steps.length };
}
