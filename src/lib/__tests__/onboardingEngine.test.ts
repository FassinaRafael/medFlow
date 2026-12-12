import { describe, expect, it } from "vitest";
import { buildInitialSeed } from "../../data/seedData";
import { remapLegacyIdsToUuids } from "../cloudSync";
import { hasOwnSchedule, isDemoSemester, shouldAutoOpenOnboarding } from "../onboardingEngine";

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
