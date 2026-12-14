import { describe, expect, it } from "vitest";
import {
  FIRST_USE_HINT_IDS,
  parseSeenHints,
  serializeSeenHints,
  shouldShowHint,
  type FirstUseHintId,
  type ShouldShowHintInput,
} from "../firstUseHints";

const base: ShouldShowHintInput = {
  id: "grade_class_tap",
  when: true,
  layer: "screen",
  seen: new Set<FirstUseHintId>(),
  suppressed: false,
  overlayHintActive: false,
};

describe("parseSeenHints", () => {
  it("returns an empty set for missing or malformed storage", () => {
    expect(parseSeenHints(null).size).toBe(0);
    expect(parseSeenHints("not json").size).toBe(0);
    expect(parseSeenHints('{"a":1}').size).toBe(0);
  });

  it("keeps known ids and drops unknown values", () => {
    const seen = parseSeenHints('["global_search","old_hint",3,"grade_class_tap"]');
    expect([...seen].sort()).toEqual(["global_search", "grade_class_tap"]);
  });

  it("round-trips through serialize in catalog order", () => {
    const seen = new Set<FirstUseHintId>(["global_search", "grade_class_tap"]);
    const raw = serializeSeenHints(seen);
    expect(JSON.parse(raw)).toEqual(["grade_class_tap", "global_search"]);
    expect(parseSeenHints(raw)).toEqual(seen);
  });

  it("has unique ids", () => {
    expect(new Set(FIRST_USE_HINT_IDS).size).toBe(FIRST_USE_HINT_IDS.length);
  });
});

describe("shouldShowHint", () => {
  it("shows an unseen hint whose condition holds", () => {
    expect(shouldShowHint(base)).toBe(true);
  });

  it("hides when the condition is false, the hint was seen, or the tour is open", () => {
    expect(shouldShowHint({ ...base, when: false })).toBe(false);
    expect(shouldShowHint({ ...base, seen: new Set(["grade_class_tap"]) })).toBe(false);
    expect(shouldShowHint({ ...base, suppressed: true })).toBe(false);
  });

  it("makes screen hints wait while an overlay hint is showing", () => {
    expect(shouldShowHint({ ...base, overlayHintActive: true })).toBe(false);
    expect(
      shouldShowHint({ ...base, id: "focus_floating_bar", layer: "overlay", overlayHintActive: true }),
    ).toBe(true);
  });
});
