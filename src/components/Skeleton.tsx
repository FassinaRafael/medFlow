import type { ReactNode } from "react";

interface SkeletonProps {
  /** Size, shape and spacing, e.g. `h-4 w-32 rounded-sm`. */
  className?: string;
}

/** One loading placeholder block with a soft sweep (static with reduced motion). */
export function Skeleton({ className = "h-4 w-full rounded-sm" }: SkeletonProps) {
  return <span aria-hidden="true" className={`skeleton block ${className}`} />;
}

interface SkeletonGroupProps {
  /** Announced to screen readers, e.g. "Carregando resumo diário". */
  label: string;
  className?: string;
  children: ReactNode;
}

/**
 * Wraps the skeleton blocks of one loading area. Stays invisible for the first
 * 150ms so quick loads never flash a placeholder.
 */
export function SkeletonGroup({ label, className = "", children }: SkeletonGroupProps) {
  return (
    <div role="status" aria-live="polite" className={`skeleton-reveal ${className}`}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
