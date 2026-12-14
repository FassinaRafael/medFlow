import { useState } from "react";
import { BookPlus } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { formatShortPtDate } from "../../lib/dateUtils";
import { noteDayKey } from "../../lib/practiceTabEngine";
import { EASE_CLINICAL } from "../../lib/motion";
import type { FieldNote } from "../../types/domain";

interface NoteQueueProps {
  /** Stable id for the heading (aria-labelledby). */
  id: string;
  title: string;
  hint: string;
  /** Notes waiting for an action, newest first. */
  notes: FieldNote[];
  onOpen: (note: FieldNote) => void;
  /** Optional row action, e.g. "Virar tema". */
  action?: { label: string; ariaPrefix: string; onClick: (note: FieldNote) => void };
  tone?: "warning" | "primary";
}

const COLLAPSED_COUNT = 3;

/** Short list of notes that still need something ("Para completar", "A pesquisar"). */
export function NoteQueue({ id, title, hint, notes, onOpen, action, tone = "warning" }: NoteQueueProps) {
  const [expanded, setExpanded] = useState(false);
  if (notes.length === 0) return null;

  const visible = expanded ? notes : notes.slice(0, COLLAPSED_COUNT);

  return (
    <section
      aria-labelledby={id}
      className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-page-margin lg:p-md flex flex-col gap-xs"
    >
      <div className="flex items-baseline justify-between gap-sm">
        <h2 id={id} className="font-title text-title-md text-on-surface">
          {title}{" "}
          <span className={`tabular-nums ${tone === "warning" ? "text-warning" : "text-primary"}`}>
            ({notes.length})
          </span>
        </h2>
        <span className="font-label text-label-sm text-on-surface-secondary">{hint}</span>
      </div>

      <ul className="flex flex-col divide-y divide-outline">
        <AnimatePresence initial={false}>
          {visible.map((note) => (
            <m.li
              key={note.id}
              layout
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18, ease: EASE_CLINICAL }}
              className="flex items-center gap-sm py-xs"
            >
              <button
                type="button"
                onClick={() => onOpen(note)}
                className="flex-1 min-w-0 text-left py-xs rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="block font-body text-body-md text-on-surface truncate">{note.title}</span>
                <span className="block font-label text-label-sm text-on-surface-secondary">
                  {formatShortPtDate(noteDayKey(note))}
                </span>
              </button>
              {action ? (
                <button
                  type="button"
                  onClick={() => action.onClick(note)}
                  aria-label={`${action.ariaPrefix}: ${note.title}`}
                  className="shrink-0 inline-flex items-center gap-xs px-sm py-xs min-h-[36px] rounded-full bg-primary-container text-primary font-label text-label-sm hover:opacity-85 transition-opacity focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <BookPlus className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>{action.label}</span>
                </button>
              ) : null}
            </m.li>
          ))}
        </AnimatePresence>
      </ul>

      {notes.length > COLLAPSED_COUNT ? (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="self-start font-label text-label-md text-primary py-xs"
        >
          {expanded ? "Mostrar menos" : `Ver todas (${notes.length})`}
        </button>
      ) : null}
    </section>
  );
}
