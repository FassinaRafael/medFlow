import { describe, expect, it } from "vitest";
import { msUntilNextBoundary } from "../dateUtils";

describe("msUntilNextBoundary", () => {
  it("waits until the next full minute", () => {
    expect(msUntilNextBoundary(new Date(2026, 11, 13, 9, 30, 45, 500), 60_000)).toBe(14_500);
  });

  it("waits a full interval when already on the boundary", () => {
    expect(msUntilNextBoundary(new Date(2026, 11, 13, 9, 30, 0, 0), 60_000)).toBe(60_000);
  });
});
