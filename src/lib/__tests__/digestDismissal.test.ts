import { describe, expect, it } from "vitest";
import {
  buildDigestDismissal,
  isDigestDismissed,
  parseDigestDismissal,
  selectTodayAlertItems,
  serializeDigestDismissal,
  type TodayAlertItem,
} from "../digestDismissal";
import type { DigestItem } from "../reminderEngine";

const TODAY = "2026-12-13";

function exam(overrides: Partial<Extract<DigestItem, { kind: "exam" }>> = {}): TodayAlertItem {
  return {
    kind: "exam",
    examId: "exam-1",
    subjectId: "sub-1",
    title: "P1",
    examDate: "2026-12-16",
    examTime: "08:00",
    daysLeft: 3,
    overdueTopics: 0,
    ...overrides,
  };
}

function absences(
  overrides: Partial<Extract<DigestItem, { kind: "absences" }>> = {},
): TodayAlertItem {
  return {
    kind: "absences",
    subjectId: "sub-1",
    absences: 2,
    maxAbsences: 4,
    remaining: 2,
    limitReached: false,
    ...overrides,
  };
}

describe("selectTodayAlertItems", () => {
  it("drops overdue reviews and keeps the order", () => {
    const overdue: DigestItem = { kind: "overdueReviews", count: 3, oldestDueDate: "2026-12-10" };
    expect(selectTodayAlertItems([exam(), overdue, absences()])).toEqual([exam(), absences()]);
  });
});

describe("isDigestDismissed", () => {
  it("is not dismissed without a stored dismissal", () => {
    expect(isDigestDismissed([exam()], null, TODAY)).toBe(false);
  });

  it("stays dismissed when nothing got worse", () => {
    const dismissal = buildDigestDismissal([exam(), absences()], TODAY);
    expect(isDigestDismissed([exam(), absences()], dismissal, TODAY)).toBe(true);
    expect(isDigestDismissed([exam()], dismissal, TODAY)).toBe(true);
  });

  it("shows again when an item is new or worse", () => {
    const dismissal = buildDigestDismissal([exam(), absences()], TODAY);
    expect(isDigestDismissed([exam(), exam({ examId: "exam-2" })], dismissal, TODAY)).toBe(false);
    expect(
      isDigestDismissed([absences({ absences: 3, remaining: 1 })], dismissal, TODAY),
    ).toBe(false);
  });

  it("shows again when the absence limit gets lower", () => {
    const dismissal = buildDigestDismissal([absences()], TODAY);
    expect(
      isDigestDismissed([absences({ maxAbsences: 3, remaining: 1 })], dismissal, TODAY),
    ).toBe(false);
  });

  it("expires on a new day", () => {
    const dismissal = buildDigestDismissal([exam()], TODAY);
    expect(isDigestDismissed([exam()], dismissal, "2026-12-14")).toBe(false);
  });

  it("counts nothing to show as dismissed", () => {
    expect(isDigestDismissed([], null, TODAY)).toBe(true);
  });
});

describe("parseDigestDismissal", () => {
  it("rejects a legacy signature or missing value", () => {
    expect(parseDigestDismissal("2026-08-17|rev:2")).toBeNull();
    expect(parseDigestDismissal(null)).toBeNull();
    expect(parseDigestDismissal('{"dateKey":1}')).toBeNull();
  });

  it("round-trips a serialized dismissal", () => {
    const dismissal = buildDigestDismissal([exam(), absences()], TODAY);
    expect(parseDigestDismissal(serializeDigestDismissal(dismissal))).toEqual(dismissal);
  });
});
