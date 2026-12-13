import { describe, expect, it } from "vitest";
import {
  describeReviewCounts,
  isTimelineBlockPast,
  pickGuideBanner,
  shouldShowAbsenceAllowance,
  suggestPlannerWindow,
} from "../todayScreenEngine";

describe("pickGuideBanner", () => {
  it("shows one banner by priority: demo, getting started, local mode", () => {
    expect(pickGuideBanner({ isDemo: true, showGettingStarted: true, showLocalMode: true })).toBe(
      "demo",
    );
    expect(pickGuideBanner({ isDemo: false, showGettingStarted: true, showLocalMode: true })).toBe(
      "gettingStarted",
    );
    expect(pickGuideBanner({ isDemo: false, showGettingStarted: false, showLocalMode: true })).toBe(
      "localMode",
    );
    expect(
      pickGuideBanner({ isDemo: false, showGettingStarted: false, showLocalMode: false }),
    ).toBeNull();
  });
});

describe("shouldShowAbsenceAllowance", () => {
  it("shows the allowance only when attendance is at risk", () => {
    expect(shouldShowAbsenceAllowance("neutral")).toBe(false);
    expect(shouldShowAbsenceAllowance("warning")).toBe(true);
    expect(shouldShowAbsenceAllowance("error")).toBe(true);
  });
});

describe("suggestPlannerWindow", () => {
  it("starts no earlier than 08:00", () => {
    expect(suggestPlannerWindow(7 * 60)).toEqual({ startTime: "08:00", endTime: "10:00" });
  });

  it("starts at the next quarter hour and lasts two hours", () => {
    expect(suggestPlannerWindow(14 * 60 + 5)).toEqual({ startTime: "14:15", endTime: "16:15" });
  });

  it("ends by 23:45", () => {
    expect(suggestPlannerWindow(22 * 60 + 50)).toEqual({ startTime: "23:00", endTime: "23:45" });
  });

  it("never starts before now late in the evening", () => {
    expect(suggestPlannerWindow(23 * 60 + 30)).toEqual({ startTime: "23:30", endTime: "23:45" });
  });

  it("offers no window once the day is over", () => {
    expect(suggestPlannerWindow(23 * 60 + 40)).toBeNull();
    expect(suggestPlannerWindow(23 * 60 + 50)).toBeNull();
  });

  it("skips past a class taking the suggested start", () => {
    const busy = [{ startTime: "13:30", endTime: "17:20" }];
    expect(suggestPlannerWindow(14 * 60, busy)).toEqual({ startTime: "17:30", endTime: "19:30" });
  });

  it("ends the window when the next class starts", () => {
    const busy = [{ startTime: "09:00", endTime: "12:00" }];
    expect(suggestPlannerWindow(7 * 60, busy)).toEqual({ startTime: "08:00", endTime: "09:00" });
  });

  it("looks for the next gap when one is too short", () => {
    const busy = [
      { startTime: "08:10", endTime: "12:00" },
      { startTime: "13:00", endTime: "14:00" },
    ];
    expect(suggestPlannerWindow(7 * 60, busy)).toEqual({ startTime: "12:00", endTime: "13:00" });
  });

  it("offers no window when classes fill the rest of the day", () => {
    expect(suggestPlannerWindow(20 * 60, [{ startTime: "19:00", endTime: "23:59" }])).toBeNull();
  });
});

describe("isTimelineBlockPast", () => {
  it("marks blocks that ended today", () => {
    expect(isTimelineBlockPast("10:00", 600, true)).toBe(true);
    expect(isTimelineBlockPast("10:01", 600, true)).toBe(false);
    expect(isTimelineBlockPast("10:00", 900, false)).toBe(false);
  });
});

describe("describeReviewCounts", () => {
  it("summarizes pending and overdue reviews", () => {
    expect(describeReviewCounts(0, 0)).toBe("Nada para revisar hoje");
    expect(describeReviewCounts(3, 0)).toBe("3 para hoje");
    // pending already includes the overdue ones
    expect(describeReviewCounts(3, 1)).toBe("2 para hoje · 1 atrasada");
    expect(describeReviewCounts(5, 2)).toBe("3 para hoje · 2 atrasadas");
    expect(describeReviewCounts(2, 2)).toBe("2 atrasadas");
  });
});
