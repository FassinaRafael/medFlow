import type { ReactNode } from "react";
import { SlidingPill } from "./MotionPrimitives";

export interface SegmentedOption<T extends string> {
  id: T;
  label: ReactNode;
}

interface SegmentedControlProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  /** Shared SlidingPill id; must be unique per control on screen. */
  layoutId: string;
  ariaLabel: string;
  /** `fill` stretches options over the full width (mobile). */
  layout?: "inline" | "fill";
  className?: string;
}

/** Segmented tabs (DESIGN.md → Segmented tabs) with the sliding active pill. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  ariaLabel,
  layout = "inline",
  className = "",
}: SegmentedControlProps<T>) {
  const fill = layout === "fill";
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`p-xs bg-surface-subtle border border-outline rounded-md gap-xs ${
        fill ? "grid" : "inline-flex"
      } ${className}`}
      style={fill ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` } : undefined}
    >
      {options.map((option) => {
        const selected = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(option.id)}
            className={`relative isolate rounded-sm font-label text-body-medium transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              fill ? "py-2 px-sm min-h-[40px]" : "px-md py-xs"
            } ${selected ? "text-on-surface" : "text-on-surface-secondary hover:text-on-surface"}`}
          >
            {selected ? (
              <SlidingPill
                layoutId={layoutId}
                className="inset-0 -z-10 rounded-sm bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
              />
            ) : null}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
