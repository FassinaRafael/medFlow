import { AnimatePresence, m } from "motion/react";
import { Lightbulb } from "lucide-react";
import type { ReactNode } from "react";
import { useFirstUseHints } from "../hooks/useFirstUseHints";
import { shouldShowHint, type FirstUseHintId, type FirstUseHintLayer } from "../lib/firstUseHints";
import { FADE, FADE_EXIT } from "../lib/motion";

interface FirstUseHintProps {
  id: FirstUseHintId;
  /** Screen condition: the thing the hint explains is on screen. */
  when: boolean;
  children: ReactNode;
  layer?: FirstUseHintLayer;
  /** Small caret pointing at what the hint explains. */
  caret?: "up" | "down" | "none";
  /** Extra classes for the outer wrapper (spacing). */
  className?: string;
  /** Flat variant for use inside another card (the floating focus bar). */
  embedded?: boolean;
}

/**
 * Inline "first time here" tip. Shows once per device, until "Entendi" or until
 * the user does what it explains (callers mark it seen through the context).
 */
export function FirstUseHint({
  id,
  when,
  children,
  layer = "screen",
  caret = "none",
  className = "",
  embedded = false,
}: FirstUseHintProps) {
  const hints = useFirstUseHints();
  const visible =
    hints !== null &&
    shouldShowHint({
      id,
      when,
      layer,
      seen: hints.seen,
      suppressed: hints.suppressed,
      overlayHintActive: hints.overlayHintActive,
    });

  return (
    <AnimatePresence initial={false}>
      {visible ? (
        <m.aside
          key={id}
          aria-label="Dica"
          initial={{ opacity: 0, y: caret === "up" ? -4 : 4 }}
          animate={{ opacity: 1, y: 0, transition: FADE }}
          exit={{ opacity: 0, transition: FADE_EXIT }}
          className={`relative ${className}`}
        >
          {caret === "up" ? <Caret position="top" /> : null}
          <div
            className={`flex items-start gap-sm px-md py-sm font-body text-body-md text-on-primary-container ${
              embedded
                ? "bg-primary-container/70 border-b border-outline"
                : "bg-primary-container border border-primary/20 rounded-md"
            }`}
          >
            <Lightbulb className="w-4 h-4 mt-0.5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
            <p className="flex-1 min-w-0 text-pretty">{children}</p>
            <button
              type="button"
              onClick={() => hints?.markSeen(id)}
              className="shrink-0 -my-xxs px-sm py-xxs min-h-[32px] rounded-sm font-label text-label-md text-primary hover:bg-surface-card/60 transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Entendi
            </button>
          </div>
          {caret === "down" ? <Caret position="bottom" /> : null}
        </m.aside>
      ) : null}
    </AnimatePresence>
  );
}

function Caret({ position }: { position: "top" | "bottom" }) {
  return (
    <span
      aria-hidden="true"
      className={`absolute left-6 z-10 w-2.5 h-2.5 rotate-45 bg-primary-container border-primary/20 ${
        position === "top" ? "-top-1 border-l border-t" : "-bottom-1 border-r border-b"
      }`}
    />
  );
}
