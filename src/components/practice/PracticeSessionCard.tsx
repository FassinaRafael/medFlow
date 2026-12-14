import { Navigation, NotebookPen } from "lucide-react";
import { AnimatedCheck } from "../MotionPrimitives";
import {
  getClassBadgeClasses,
  getClassCardClasses,
  isFortnightlyClass,
} from "../../lib/classCardStyles";
import { formatPracticeWhen, type FeaturedPractice } from "../../lib/practiceTabEngine";
import type { PracticeLocation, Subject } from "../../types/domain";

interface PracticeSessionCardProps {
  featured: FeaturedPractice;
  subject?: Subject;
  location?: PracticeLocation;
  checkedItems: string[];
  now: Date;
  isReadOnly: boolean;
  onToggleItem: (item: string) => void;
  onAnnotate: () => void;
  /** Practice ended and not registered yet: the main action becomes the guided debrief. */
  debriefPending?: boolean;
  onDebrief?: () => void;
  onDismissDebrief?: () => void;
}

export function PracticeSessionCard({
  featured,
  subject,
  location,
  checkedItems,
  now,
  isReadOnly,
  onToggleItem,
  onAnnotate,
  debriefPending = false,
  onDebrief,
  onDismissDebrief,
}: PracticeSessionCardProps) {
  const { classSession, isToday } = featured;
  const fortnightly = isFortnightlyClass(classSession.frequency);
  const items = location?.defaultChecklist ?? [];
  const checkedSet = new Set(checkedItems);
  const checkedCount = items.filter((item) => checkedSet.has(item)).length;
  const place = location?.name ?? (classSession.roomOrObs || "Local não definido");

  return (
    <article
      aria-label={isToday ? "Prática de hoje" : "Próxima prática"}
      className={`rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col ${getClassCardClasses(
        { isPractice: true, isFortnightly: fortnightly, interactive: false, accentSide: "top" },
      )}`}
    >
      {!fortnightly ? <div className="w-full h-[3px] bg-practice" aria-hidden="true" /> : null}
      <div className="p-page-margin lg:p-md flex flex-col gap-sm">
        <div className="flex items-center justify-between gap-xs">
          <span className="font-label text-label-sm text-on-practice-container uppercase tracking-wider">
            {isToday ? "Prática de hoje" : "Próxima prática"}
          </span>
          {fortnightly ? (
            <span
              className={`shrink-0 inline-flex items-center px-1.5 py-[1px] rounded-sm font-label text-label-sm ${getClassBadgeClasses(true, true)}`}
            >
              Quinzenal
            </span>
          ) : null}
        </div>

        <div className="flex flex-col gap-xs">
          <h2 className="font-title text-title-md text-on-surface line-clamp-2">
            {subject?.name ?? "Prática clínica"}
          </h2>
          <p className="font-label text-label-md text-on-surface-secondary tabular-nums">
            {formatPracticeWhen(featured, now)} · {place}
          </p>
        </div>

        {items.length > 0 ? (
          <div className="pt-sm border-t border-outline flex flex-col gap-xs">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm text-on-surface-secondary uppercase tracking-wider">
                Checklist
              </span>
              <span className="font-label text-label-sm text-primary tabular-nums">
                {checkedCount}/{items.length}
              </span>
            </div>
            <ul className="flex flex-col">
              {items.map((item) => {
                const checked = checkedSet.has(item);
                return (
                  <li key={item}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      disabled={isReadOnly}
                      onClick={() => onToggleItem(item)}
                      className={`w-full flex items-center gap-sm py-xs min-h-[36px] text-left rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                        isReadOnly ? "opacity-75 cursor-not-allowed" : ""
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-sm flex items-center justify-center shrink-0 transition-colors duration-120 ease-out ${
                          checked
                            ? "bg-primary border border-primary"
                            : "bg-surface-card border border-outline-dashed"
                        }`}
                      >
                        <AnimatedCheck checked={checked} className="w-3 h-3 text-on-primary" strokeWidth={1.75} />
                      </span>
                      <span
                        className={`font-body text-body-md ${
                          checked ? "text-on-surface-secondary line-through" : "text-on-surface"
                        }`}
                      >
                        {item}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-sm pt-xs">
          {debriefPending && onDebrief && !isReadOnly ? (
            <>
              <button
                type="button"
                onClick={onDebrief}
                className="inline-flex items-center gap-xs px-md py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <NotebookPen className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Registrar a prática de hoje (2 min)</span>
              </button>
              {onDismissDebrief ? (
                <button
                  type="button"
                  onClick={onDismissDebrief}
                  className="px-sm py-sm min-h-[40px] font-label text-label-md text-on-surface-secondary hover:text-on-surface"
                >
                  Agora não
                </button>
              ) : null}
            </>
          ) : isToday && !isReadOnly ? (
            <button
              type="button"
              onClick={onAnnotate}
              className="inline-flex items-center gap-xs px-md py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <NotebookPen className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Anotar sobre esta prática</span>
            </button>
          ) : null}
          {location?.mapsUrl ? (
            <a
              href={location.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-xs px-md py-sm min-h-[40px] bg-surface-card text-on-surface border border-outline rounded-md font-label text-body-medium hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Navigation className="w-4 h-4 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
              <span>Abrir no Maps</span>
            </a>
          ) : null}
        </div>
      </div>
    </article>
  );
}
