import { describe, expect, it } from "vitest";
import {
  getClassBadgeClasses,
  getClassCardClasses,
  getDesktopClassMinHeight,
  isFortnightlyClass,
} from "../classCardStyles";

describe("classCardStyles", () => {
  it("identifies fortnightly frequencies accurately", () => {
    expect(isFortnightlyClass("weekly")).toBe(false);
    expect(isFortnightlyClass("week_a")).toBe(true);
    expect(isFortnightlyClass("week_b")).toBe(true);
  });

  it("scales desktop class min-height proportionally to duration with safe clamps", () => {
    expect(getDesktopClassMinHeight(60)).toBe(86);
    expect(getDesktopClassMinHeight(90)).toBe(101);
    expect(getDesktopClassMinHeight(120)).toBe(116);
    expect(getDesktopClassMinHeight(180)).toBe(146);
    expect(getDesktopClassMinHeight(240)).toBe(176);

    expect(getDesktopClassMinHeight(60)).toBeLessThan(getDesktopClassMinHeight(120));
    expect(getDesktopClassMinHeight(120)).toBeLessThan(getDesktopClassMinHeight(180));
    expect(getDesktopClassMinHeight(180)).toBeLessThan(getDesktopClassMinHeight(240));

    expect(getDesktopClassMinHeight(0)).toBe(84);
    expect(getDesktopClassMinHeight(600)).toBe(184);
  });

  it("applies dashed and thick side borders for fortnightly classes", () => {
    const practiceLeft = getClassCardClasses({
      isPractice: true,
      isFortnightly: true,
    });
    expect(practiceLeft).toContain("border-dashed");
    expect(practiceLeft).toContain("border-l-4");
    expect(practiceLeft).toContain("border-l-practice");

    const theoryTop = getClassCardClasses({
      isPractice: false,
      isFortnightly: true,
      accentSide: "top",
    });
    expect(theoryTop).toContain("border-dashed");
    expect(theoryTop).toContain("border-t-4");
    expect(theoryTop).toContain("border-t-theory");

    const weeklyCard = getClassCardClasses({
      isPractice: true,
      isFortnightly: false,
    });
    expect(weeklyCard).toContain("border-outline");
    expect(weeklyCard).not.toContain("border-dashed");
  });

  it("styles fortnightly badges with dashed borders and weekly badges without", () => {
    expect(getClassBadgeClasses(true, true)).toContain("border-dashed");
    expect(getClassBadgeClasses(false, true)).toContain("border-dashed");
    expect(getClassBadgeClasses(true, false)).not.toContain("border-dashed");
    expect(getClassBadgeClasses(false, false)).not.toContain("border-dashed");
  });
});
