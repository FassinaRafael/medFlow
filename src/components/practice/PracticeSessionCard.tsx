import { useEffect, useState } from "react";
import { Check, ChevronDown, Navigation, NotebookPen } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { AnimatedCheck } from "../MotionPrimitives";
import {
  getClassBadgeClasses,
  getClassCardClasses,
  isFortnightlyClass,
} from "../../lib/classCardStyles";
import { FADE, SPRING_SNAPPY } from "../../lib/motion";
import {
  formatPracticeWhen,
  resolvePracticeCardLayout,
  type FeaturedPractice,
} from "../../lib/practiceTabEngine";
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
  const [checklistOpen, setChecklistOpen] = useState(false);

  const { classSession, isToday, dateKey } = featured;
  useEffect(() => {
    setChecklistOpen(false);
  }, [classSession.id, dateKey]);

  const fortnightly = isFortnightlyClass(classSession.frequency);
  const items = location?.defaultChecklist ?? [];
  const checkedSet = new Set(checkedItems);
  const checkedCount = items.filter((item) => checkedSet.has(item)).length;
  const allChecked = items.length > 0 && checkedCount === items.length;
  const place = location?.name ?? (classSession.roomOrObs || "Local não definido");
  const subjectName = subject?.name ?? "Prática clínica";
  const layout = resolvePracticeCardLayout(featured, debriefPending);

  const collapsibleChecklist = (
    <AnimatePresence initial={false}>
      {checklistOpen && (items.length > 0 || location?.mapsUrl) ? (
        <m.div
          key="practice-checklist-drawer"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1, transition: FADE }}
          exit={{ height: 0, opacity: 0, transition: FADE }}
          className="overflow-hidden"
        >
          <div className="pt-sm mt-xs border-t border-outline flex flex-col gap-xs">
            {items.length > 0 ? (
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
                        className={`w-full flex items-center gap-sm py-xs min-h-[34px] text-left rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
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
                          <AnimatedCheck
                            checked={checked}
                            className="w-3 h-3 text-on-primary"
                            strokeWidth={1.75}
                          />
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
            ) : null}

            {layout === "ended" && location?.mapsUrl ? (
              <a
                href={location.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="self-start inline-flex items-center gap-xs px-sm py-xs min-h-[32px] bg-surface-card text-on-surface border border-outline rounded-md font-label text-label-sm hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Navigation className="w-3.5 h-3.5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
                <span>Abrir no Maps</span>
              </a>
            ) : null}
          </div>
        </m.div>
      ) : null}
    </AnimatePresence>
  );

  if (layout === "ended") {
    const hasDetails = items.length > 0 || Boolean(location?.mapsUrl);
    return (
      <article
        aria-label="Prática de hoje"
        className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex"
      >
        <div className="w-[3px] shrink-0 bg-practice" aria-hidden="true" />
        <div className="flex-1 min-w-0 px-md py-sm flex flex-col">
          <div className="flex items-center justify-between gap-sm">
            <div className="min-w-0 flex flex-col">
              <span className="font-title text-title-md text-on-surface truncate">
                {subjectName}
              </span>
              <span className="font-label text-label-sm text-on-surface-secondary truncate tabular-nums">
                Hoje, encerrada · {place}
              </span>
            </div>

            <div className="flex items-center gap-xs shrink-0">
              {!isReadOnly ? (
                <button
                  type="button"
                  onClick={onAnnotate}
                  className="inline-flex items-center gap-xs px-sm py-xs min-h-[34px] rounded-md bg-primary-container text-primary font-label text-label-sm hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <NotebookPen className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>Anotar</span>
                </button>
              ) : null}
              {hasDetails ? (
                <button
                  type="button"
                  onClick={() => setChecklistOpen((v) => !v)}
                  aria-expanded={checklistOpen}
                  aria-label="Ver checklist e local da prática"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-md text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <m.span
                    className="inline-flex"
                    animate={{ rotate: checklistOpen ? 180 : 0 }}
                    transition={SPRING_SNAPPY}
                  >
                    <ChevronDown className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </m.span>
                </button>
              ) : null}
            </div>
          </div>

          {collapsibleChecklist}
        </div>
      </article>
    );
  }

  if (layout === "debrief") {
    return (
      <article
        aria-label="Prática de hoje"
        className={`rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col ${getClassCardClasses(
          { isPractice: true, isFortnightly: fortnightly, interactive: false, accentSide: "top" },
        )}`}
      >
        {!fortnightly ? <div className="w-full h-[3px] bg-practice" aria-hidden="true" /> : null}
        <div className="p-md flex flex-col gap-sm">
          <div className="flex items-center justify-between gap-xs">
            <span className="font-label text-label-sm text-on-practice-container uppercase tracking-wider">
              Prática de hoje
            </span>
            {fortnightly ? (
              <span
                className={`shrink-0 inline-flex items-center px-1.5 py-[1px] rounded-sm font-label text-label-sm ${getClassBadgeClasses(true, true)}`}
              >
                Quinzenal
              </span>
            ) : null}
          </div>

          <div className="flex flex-col gap-xxs">
            <h2 className="font-title text-title-md text-on-surface line-clamp-2">{subjectName}</h2>
            <p className="font-label text-label-md text-on-surface-secondary tabular-nums">
              Hoje, encerrada · {place}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-xs pt-xs">
            {onDebrief && !isReadOnly ? (
              <button
                type="button"
                onClick={onDebrief}
                className="inline-flex items-center gap-xs px-md py-sm min-h-[38px] bg-primary text-on-primary rounded-md font-label text-label-md transition-opacity duration-120 ease-out hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <NotebookPen className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Registrar a prática (2 min)</span>
              </button>
            ) : null}
            {onDismissDebrief && !isReadOnly ? (
              <button
                type="button"
                onClick={onDismissDebrief}
                className="px-sm py-xs min-h-[38px] font-label text-label-md text-on-surface-secondary hover:text-on-surface"
              >
                Agora não
              </button>
            ) : null}
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      aria-label={isToday ? "Prática de hoje" : "Próxima prática"}
      className={`rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col ${getClassCardClasses(
        { isPractice: true, isFortnightly: fortnightly, interactive: false, accentSide: "top" },
      )}`}
    >
      {!fortnightly ? <div className="w-full h-[3px] bg-practice" aria-hidden="true" /> : null}
      <div className="p-md flex flex-col gap-xs">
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

        <div className="flex flex-col gap-xxs">
          <h2 className="font-title text-title-md text-on-surface line-clamp-2">{subjectName}</h2>
          <p className="font-label text-label-md text-on-surface-secondary tabular-nums">
            {formatPracticeWhen(featured, now)} · {place}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-xs pt-xs">
          {items.length > 0 ? (
            <button
              type="button"
              onClick={() => setChecklistOpen((v) => !v)}
              aria-expanded={checklistOpen}
              className={`inline-flex items-center gap-xs px-sm py-xs min-h-[34px] rounded-md font-label text-label-sm transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                allChecked
                  ? "bg-practice-container text-on-practice-container"
                  : "bg-surface-card border border-outline text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface"
              }`}
            >
              {allChecked ? (
                <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              ) : null}
              <span className="tabular-nums">
                Checklist {checkedCount}/{items.length}
              </span>
              <m.span
                className="inline-flex"
                animate={{ rotate: checklistOpen ? 180 : 0 }}
                transition={SPRING_SNAPPY}
              >
                <ChevronDown className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              </m.span>
            </button>
          ) : null}

          {isToday && !isReadOnly ? (
            <button
              type="button"
              onClick={onAnnotate}
              className="inline-flex items-center gap-xs px-sm py-xs min-h-[34px] bg-primary text-on-primary rounded-md font-label text-label-sm transition-opacity duration-120 ease-out hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <NotebookPen className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Anotar</span>
            </button>
          ) : null}

          {location?.mapsUrl ? (
            <a
              href={location.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-xs px-sm py-xs min-h-[34px] bg-surface-card text-on-surface border border-outline rounded-md font-label text-label-sm hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Navigation className="w-3.5 h-3.5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
              <span>Maps</span>
            </a>
          ) : null}
        </div>

        {collapsibleChecklist}
      </div>
    </article>
  );
}
