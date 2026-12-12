import { AnimatePresence, m } from "motion/react";
import { SPRING_SNAPPY } from "../lib/motion";

interface SlidingPillProps {
  /** Shared id: every option of the same control must use the same value. */
  layoutId: string;
  /** Position + look. Defaults to covering the option (`inset-0`). */
  className?: string;
}

/**
 * Background indicator that slides between options of a segmented control,
 * tab list or filter row. Render it inside the active option only; the option
 * needs `relative` and its content needs `relative` (z-order above the pill).
 */
export function SlidingPill({ layoutId, className = "inset-0" }: SlidingPillProps) {
  return (
    <m.span
      layoutId={layoutId}
      aria-hidden="true"
      className={`absolute ${className}`}
      transition={SPRING_SNAPPY}
    />
  );
}

interface AnimatedCheckIconProps {
  className?: string;
  strokeWidth?: number;
}

/**
 * Lucide-compatible check mark that draws its stroke when mounted.
 * Mount it only while checked so the draw plays on every check.
 */
export function AnimatedCheckIcon({ className = "w-3 h-3", strokeWidth = 2 }: AnimatedCheckIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <m.path
        d="M20 6 9 17l-5-5"
        initial={{ pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ pathLength: { duration: 0.18, ease: [0.22, 1, 0.36, 1] }, opacity: { duration: 0.05 } }}
      />
    </svg>
  );
}

interface AnimatedCheckProps extends AnimatedCheckIconProps {
  checked: boolean;
}

/**
 * Check mark for checkbox-like rows: draws only when the user checks it.
 * Items already checked on first render show it without animating.
 */
export function AnimatedCheck({ checked, className, strokeWidth }: AnimatedCheckProps) {
  return (
    <AnimatePresence initial={false}>
      {checked ? <AnimatedCheckIcon key="check" className={className} strokeWidth={strokeWidth} /> : null}
    </AnimatePresence>
  );
}
