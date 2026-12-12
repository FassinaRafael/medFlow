import { describe, expect, it } from "vitest";
import {
  SHEET_DISMISS_OFFSET_PX,
  SHEET_DISMISS_VELOCITY,
  shouldDismissSheet,
} from "../motion";

describe("shouldDismissSheet", () => {
  it("keeps the sheet open for short, slow drags", () => {
    expect(shouldDismissSheet(40, 100)).toBe(false);
    expect(shouldDismissSheet(SHEET_DISMISS_OFFSET_PX, SHEET_DISMISS_VELOCITY)).toBe(false);
  });

  it("dismisses when dragged past the distance threshold", () => {
    expect(shouldDismissSheet(SHEET_DISMISS_OFFSET_PX + 1, 0)).toBe(true);
  });

  it("dismisses on a fast downward flick even if short", () => {
    expect(shouldDismissSheet(30, SHEET_DISMISS_VELOCITY + 1)).toBe(true);
  });

  it("never dismisses on upward drags", () => {
    expect(shouldDismissSheet(-200, -900)).toBe(false);
  });
});
