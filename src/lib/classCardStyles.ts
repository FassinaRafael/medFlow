import type { ClassFrequency } from "../types/domain";

export interface ClassCardStyleOptions {
  isPractice: boolean;
  isFortnightly: boolean;
  isSelected?: boolean;
  interactive?: boolean;
  accentSide?: "left" | "top";
}

export function isFortnightlyClass(frequency: ClassFrequency): boolean {
  return frequency !== "weekly";
}

export function getClassCardClasses({
  isPractice,
  isFortnightly,
  isSelected = false,
  interactive = true,
  accentSide = "left",
}: ClassCardStyleOptions): string {
  if (!isFortnightly) {
    const surface = interactive
      ? "bg-surface-card hover:bg-surface-subtle"
      : "bg-surface-card";
    const border = isSelected
      ? "border border-primary ring-1 ring-primary"
      : "border border-outline";
    return `${surface} ${border}`;
  }

  const surface = isPractice
    ? interactive
      ? "bg-practice-container/55 hover:bg-practice-container"
      : "bg-practice-container/55"
    : interactive
      ? "bg-theory-container/55 hover:bg-theory-container"
      : "bg-theory-container/55";

  if (accentSide === "top") {
    const outerBorder = isSelected
      ? "border-primary ring-1 ring-primary"
      : isPractice
        ? "border-practice/50"
        : "border-theory/50";
    const accent = isPractice ? "border-t-4 border-t-practice" : "border-t-4 border-t-theory";
    return `${surface} border border-dashed ${outerBorder} ${accent}`;
  }

  const outerBorder = isSelected
    ? "border-primary ring-1 ring-primary"
    : isPractice
      ? "border-practice/50"
      : "border-theory/50";
  const accent = isPractice ? "border-l-4 border-l-practice" : "border-l-4 border-l-theory";
  return `${surface} border border-dashed ${outerBorder} ${accent}`;
}

export function getClassBadgeClasses(isPractice: boolean, isFortnightly: boolean): string {
  if (isFortnightly) {
    return isPractice
      ? "bg-surface-card border border-dashed border-practice/60 text-on-practice-container"
      : "bg-surface-card border border-dashed border-theory/60 text-theory";
  }

  return isPractice
    ? "bg-practice-container text-on-practice-container"
    : "bg-theory-container text-theory";
}

export function getDesktopClassMinHeight(durationMinutes: number): number {
  const safeMinutes = Math.max(30, durationMinutes);
  return Math.round(Math.min(184, Math.max(84, 56 + (safeMinutes / 60) * 30)));
}
