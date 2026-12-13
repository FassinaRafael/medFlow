import { useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { CalendarClock, ChevronRight, UserX, X } from "lucide-react";
import { FADE, FADE_EXIT } from "../lib/motion";
import {
  readDismissedDigestSignature,
  writeDismissedDigestSignature,
} from "../lib/notificationSupport";
import {
  buildDigestDismissal,
  isDigestDismissed,
  parseDigestDismissal,
  selectTodayAlertItems,
  serializeDigestDismissal,
  type DigestDismissal,
  type TodayAlertItem,
} from "../lib/digestDismissal";
import { describeDigestItem, type DailyDigest } from "../lib/reminderEngine";
import type { Subject } from "../types/domain";

interface TodayDigestBannerProps {
  digest: DailyDigest;
  todayKey: string;
  subjects: Subject[];
  onNavigateToStudies: () => void;
}

function itemReactKey(item: TodayAlertItem): string {
  return item.kind === "exam" ? `exam-${item.examId}` : `abs-${item.subjectId}`;
}

function ItemIcon({ item }: { item: TodayAlertItem }) {
  const color = item.kind === "absences" && item.limitReached ? "text-error" : "text-warning";
  const Icon = item.kind === "exam" ? CalendarClock : UserX;
  return <Icon className={`w-4 h-4 shrink-0 ${color}`} strokeWidth={1.75} aria-hidden="true" />;
}

/**
 * "Atenção hoje": exams close by and absence limits at the top of Today.
 * Overdue reviews live in the reviews card. Dismissing hides it for the day
 * unless an item is new or gets worse.
 */
export function TodayDigestBanner({
  digest,
  todayKey,
  subjects,
  onNavigateToStudies,
}: TodayDigestBannerProps) {
  const [dismissal, setDismissal] = useState<DigestDismissal | null>(() =>
    parseDigestDismissal(readDismissedDigestSignature()),
  );

  const items = selectTodayAlertItems(digest.items);
  const visible = !isDigestDismissed(items, dismissal, todayKey);

  function handleDismiss() {
    const next = buildDigestDismissal(items, todayKey);
    writeDismissedDigestSignature(serializeDigestDismissal(next));
    setDismissal(next);
  }

  const subjectName = (id: string): string | undefined => subjects.find((s) => s.id === id)?.name;

  return (
    <AnimatePresence initial={false}>
      {visible ? (
        <m.section
          key="today-digest"
          aria-labelledby="today-digest-title"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, transition: FADE_EXIT }}
          transition={FADE}
          className="bg-warning-container border border-outline rounded-lg overflow-hidden"
        >
          <div className="flex items-center justify-between gap-sm pl-page-margin pr-xs pt-xs">
            <h2
              id="today-digest-title"
              className="font-label text-label-sm text-warning uppercase tracking-wider"
            >
              Atenção hoje
            </h2>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dispensar avisos de hoje"
              className="inline-flex items-center justify-center w-10 h-10 lg:w-8 lg:h-8 rounded-md text-on-surface-secondary transition-colors duration-120 ease-out hover:bg-surface-card hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <ul className="flex flex-col pb-xs">
            {items.map((item) => {
              const copy = describeDigestItem(item, subjectName(item.subjectId));
              return (
                <li key={itemReactKey(item)}>
                  <button
                    type="button"
                    onClick={onNavigateToStudies}
                    className="w-full text-left px-page-margin py-sm min-h-[44px] flex items-center gap-md transition-colors duration-120 ease-out hover:bg-surface-card/60 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                  >
                    <ItemIcon item={item} />
                    <span className="flex flex-col min-w-0 flex-1">
                      <span className="font-body text-body-medium text-on-surface text-pretty">
                        {copy.title}
                      </span>
                      {copy.detail ? (
                        <span className="font-label text-label-md text-on-surface-secondary tabular-nums">
                          {copy.detail}
                        </span>
                      ) : null}
                    </span>
                    <ChevronRight
                      className="w-4 h-4 text-on-surface-secondary shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </m.section>
      ) : null}
    </AnimatePresence>
  );
}
