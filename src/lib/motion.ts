import type { Transition } from "motion/react";

/**
 * Motion tokens for MedFlow's clinical-editorial UI.
 * Crisp, no visible bounce. Durations stay within 120–260ms.
 * Reduced motion is handled globally by `<MotionConfig reducedMotion="user">`.
 */

/** Tabs, segmented controls, pills, checks. */
export const SPRING_SNAPPY: Transition = {
  type: "spring",
  stiffness: 520,
  damping: 38,
  mass: 0.8,
};

/** Bottom sheets and side drawers (open, close, drag release). */
export const SPRING_SHEET: Transition = {
  type: "spring",
  stiffness: 420,
  damping: 40,
  mass: 0.9,
};

export const EASE_CLINICAL = [0.22, 1, 0.36, 1] as const;
export const EASE_EXIT = [0.3, 0, 1, 1] as const;

/** Content crossfades, backdrops, screen switches. */
export const FADE: Transition = { duration: 0.18, ease: EASE_CLINICAL };
export const FADE_EXIT: Transition = { duration: 0.15, ease: EASE_EXIT };

/**
 * Counting numbers (`AnimatedNumber`) and meter bars that follow them.
 * Longer than the other tokens on purpose: below ~350ms the count is unreadable.
 */
export const NUMBER_TWEEN: Transition = { duration: 0.45, ease: EASE_CLINICAL };

/** Hover/press colour and opacity changes. */
export const STATE_CHANGE: Transition = { duration: 0.12, ease: "easeOut" };

/** Bottom sheet drag-to-dismiss thresholds. */
export const SHEET_DISMISS_OFFSET_PX = 120;
export const SHEET_DISMISS_VELOCITY = 500;

export function shouldDismissSheet(offsetY: number, velocityY: number): boolean {
  return offsetY > SHEET_DISMISS_OFFSET_PX || velocityY > SHEET_DISMISS_VELOCITY;
}

/** Tap feedback presets. */
export const TAP_SCALE = { scale: 0.97 } as const;
export const TAP_SCALE_SUBTLE = { scale: 0.985 } as const;
