import { useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { BellRing, CalendarClock, ChevronRight, UserX, X } from "lucide-react";
import { FADE, FADE_EXIT } from "../lib/motion";
import {
  readDismissedDigestSignature,
  writeDismissedDigestSignature,
} from "../lib/notificationSupport";
import { describeDigestItem, type DailyDigest, type DigestItem } from "../lib/reminderEngine";
import type { Subject } from "../types/domain";

interface TodayDigestBannerProps {
  digest: DailyDigest;
  subjects: Subject[];
  onNavigateToStudies: () => void;
}

const MAX_VISIBLE_ITEMS = 3;

function itemReactKey(item: DigestItem): string {
  if (item.kind === "exam") return `exam-${item.examId}`;
  if (item.kind === "absences") return `abs-${item.subjectId}`;
  return "overdue-reviews";
}

function ItemIcon({ item }: { item: DigestItem }) {
  const urgent =
    (item.kind === "exam" && item.daysLeft <= 1) || (item.kind === "absences" && item.limitReached);
  const color = urgent && item.kind === "absences" ? "text-error" : "text-warning";
  const Icon = item.kind === "exam" ? CalendarClock : item.kind === "absences" ? UserX : BellRing;
  return <Icon className={`w-4 h-4 shrink-0 ${color}`} strokeWidth={1.75} aria-hidden="true" />;
}

/**
 * "Atenção hoje": exams close by, absence limits and overdue reviews in one
 * card at the top of Today. Dismissing hides it until its content changes.
 */
export function TodayDigestBanner({ digest, subjects, onNavigateToStudies }: TodayDigestBannerProps) {
  const [dismissedSignature, setDismissedSignature] = useState<string | null>(() =>
    readDismissedDigestSignature(),
  );

  const visible = digest.items.length > 0 && digest.signature !== dismissedSignature;
  const shown = digest.items.slice(0, MAX_VISIBLE_ITEMS);
  const hiddenCount = digest.items.length - shown.length;

  function handleDismiss() {
    writeDismissedDigestSignature(digest.signature);
    setDismissedSignature(digest.signature);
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
            {shown.map((item) => {
              const subjectId = item.kind === "overdueReviews" ? undefined : item.subjectId;
              const copy = describeDigestItem(item, subjectId ? subjectName(subjectId) : undefined);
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

          {hiddenCount > 0 ? (
            <button
              type="button"
              onClick={onNavigateToStudies}
              className="w-full text-left px-page-margin py-sm min-h-[40px] border-t border-outline/60 font-label text-label-md text-warning transition-colors duration-120 ease-out hover:bg-surface-card/60 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
            >
              Ver mais {hiddenCount} {hiddenCount === 1 ? "aviso" : "avisos"} em Estudos
            </button>
          ) : null}
        </m.section>
      ) : null}
    </AnimatePresence>
  );
}
