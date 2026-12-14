import { SlidingPill } from "../MotionPrimitives";
import { formatShortPtDate, toDateKey } from "../../lib/dateUtils";
import { isResearchPending } from "../../lib/practiceTabEngine";
import type { FieldNote } from "../../types/domain";

interface PracticeNoteCardProps {
  note: FieldNote;
  subjectName?: string;
  /** Location + date line; off inside a day group, whose header already says both. */
  showMeta: boolean;
  locationName?: string;
  selected: boolean;
  onSelect: () => void;
}

function shortDate(iso: string): string {
  const parsed = new Date(iso);
  return formatShortPtDate(Number.isNaN(parsed.getTime()) ? iso.slice(0, 10) : toDateKey(parsed));
}

export function PracticeNoteCard({
  note,
  subjectName,
  showMeta,
  locationName,
  selected,
  onSelect,
}: PracticeNoteCardProps) {
  const pending = isResearchPending(note);
  const tags = note.tags.filter((t) => t !== "pesquisar");

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? "true" : undefined}
      className={`relative w-full text-left rounded-lg border shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-page-margin lg:p-md flex flex-col gap-xs transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        selected
          ? "bg-surface-card border-outline lg:bg-primary-container lg:border-primary/40"
          : "bg-surface-card border-outline hover:bg-surface-subtle"
      }`}
    >
      {selected ? (
        <SlidingPill
          layoutId="practice-active-note"
          className="hidden lg:block left-0 top-md bottom-md w-1 rounded-r-full bg-primary"
        />
      ) : null}

      {showMeta || subjectName ? (
        <span className="font-label text-label-sm text-on-surface-secondary truncate">
          {[subjectName, showMeta ? (locationName ?? "Sem local") : null, showMeta ? shortDate(note.createdAt) : null]
            .filter(Boolean)
            .join(" · ")}
        </span>
      ) : null}

      <h3 className="font-title text-title-md text-on-surface line-clamp-2 break-words">{note.title}</h3>

      {note.content ? (
        <p className="font-body text-body-md text-on-surface-secondary line-clamp-2 text-pretty">
          {/* Debrief notes use "## " section headings; the preview shows plain text. */}
          {note.content.replace(/^#{1,3}\s+/gm, "")}
        </p>
      ) : null}

      {pending || tags.length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-sm gap-y-xs pt-xs">
          {pending ? (
            <span className="font-label text-label-sm text-warning">#pesquisar</span>
          ) : null}
          {tags.map((tag) => (
            <span key={tag} className="font-label text-label-sm text-on-surface-secondary">
              #{tag}
            </span>
          ))}
        </div>
      ) : null}
    </button>
  );
}
