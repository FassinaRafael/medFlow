import { describe, expect, it } from "vitest";
import { buildInitialSeed } from "../../data/seedData";
import { remapLegacyIdsToUuids } from "../cloudSync";
import {
  computeGettingStarted,
  hasOwnSchedule,
  isDemoSemester,
  shouldAutoOpenOnboarding,
} from "../onboardingEngine";

const ownSemester = { code: "P6", createdAt: "2026-08-20T12:34:56.000Z" };

describe("isDemoSemester", () => {
  it("recognises every seed semester", () => {
    const seed = buildInitialSeed(new Date(2026, 8, 1));
    expect(seed.semesters.length).toBeGreaterThan(0);
    for (const semester of seed.semesters) {
      expect(isDemoSemester(semester)).toBe(true);
    }
  });

  it("still recognises seed semesters after their ids are remapped to UUIDs", () => {
    const seed = buildInitialSeed(new Date(2026, 8, 1));
    const remapped = remapLegacyIdsToUuids({ ...seed, checklistStates: [], classAttendance: [] });
    expect(remapped.semesters.every((s) => isDemoSemester(s))).toBe(true);
  });

  it("does not flag a user's own semester", () => {
    expect(isDemoSemester(ownSemester)).toBe(false);
    expect(isDemoSemester(null)).toBe(false);
    expect(isDemoSemester(undefined)).toBe(false);
  });
});

describe("hasOwnSchedule", () => {
  it("is false for seed-only data and true once a real semester exists", () => {
    const seed = buildInitialSeed(new Date(2026, 8, 1));
    expect(hasOwnSchedule(seed.semesters)).toBe(false);
    expect(hasOwnSchedule([])).toBe(false);
    expect(hasOwnSchedule([...seed.semesters, ownSemester])).toBe(true);
  });
});

describe("shouldAutoOpenOnboarding", () => {
  it("never opens once completed", () => {
    expect(shouldAutoOpenOnboarding({ completed: true, isSignedIn: false, semesters: [] })).toBe(false);
  });

  it("opens for a first-time visitor on demo data", () => {
    const seed = buildInitialSeed(new Date(2026, 8, 1));
    expect(
      shouldAutoOpenOnboarding({ completed: false, isSignedIn: false, semesters: seed.semesters }),
    ).toBe(true);
  });

  it("opens for a new account with no schedule yet", () => {
    expect(shouldAutoOpenOnboarding({ completed: false, isSignedIn: true, semesters: [] })).toBe(true);
  });

  it("skips a returning user who already has their own schedule", () => {
    expect(
      shouldAutoOpenOnboarding({ completed: false, isSignedIn: true, semesters: [ownSemester] }),
    ).toBe(false);
  });
});

describe("computeGettingStarted", () => {
  const seed = buildInitialSeed(new Date(2026, 8, 1));
  const own = { id: "own-1", ...ownSemester };

  it("ignores demo data, which ships with exams", () => {
    const progress = computeGettingStarted({
      semesters: seed.semesters,
      exams: seed.exams,
      freeWindowBlocks: seed.semesters.map((s) => ({ semesterId: s.id })),
      parityConfirmed: false,
    });
    expect(seed.exams.length).toBeGreaterThan(0);
    expect(progress.doneCount).toBe(0);
    expect(progress.allDone).toBe(false);
  });

  it("ticks each step from the user's own data", () => {
    const progress = computeGettingStarted({
      semesters: [...seed.semesters, own],
      exams: [{ semesterId: "own-1" }],
      freeWindowBlocks: [],
      parityConfirmed: true,
    });
    expect(progress.steps.map((s) => [s.id, s.done])).toEqual([
      ["own_schedule", true],
      ["week_parity", true],
      ["first_exam", true],
      ["first_study_window", false],
    ]);
    expect(progress.doneCount).toBe(3);
    expect(progress.total).toBe(4);
  });

  it("is all done once every step is complete", () => {
    const progress = computeGettingStarted({
      semesters: [own],
      exams: [{ semesterId: "own-1" }],
      freeWindowBlocks: [{ semesterId: "own-1" }],
      parityConfirmed: true,
    });
    expect(progress.allDone).toBe(true);
  });
});
