import { MapPin, User } from "lucide-react";
import { AttendanceMark, ClassCardActionBar } from "../ClassCardParts";
import {
  getClassBadgeClasses,
  getClassCardClasses,
  isFortnightlyClass,
} from "../../lib/classCardStyles";
import type {
  AttendanceStatus,
  ClassSession,
  PracticeLocation,
  Subject,
} from "../../types/domain";
import { getClassFrequencyLabel, type ClassCardState } from "./gradeConstants";

interface MobileClassCardProps {
  cls: ClassSession;
  subject: Subject | undefined;
  location: PracticeLocation | undefined;
  card: ClassCardState;
  onOpen: () => void;
  onSetAttendance: (status: AttendanceStatus) => void;
  onCreateFieldNote: () => void;
}

/** Class of the selected day (mobile) with its contextual action. */
export function MobileClassCard({
  cls,
  subject,
  location,
  card,
  onOpen,
  onSetAttendance,
  onCreateFieldNote,
}: MobileClassCardProps) {
  const isPractice = cls.classType === "practice";
  const isFortnightly = isFortnightlyClass(cls.frequency);
  const prof = cls.professorOverride || subject?.professor || "A definir";
  const freqLabel = getClassFrequencyLabel(isPractice, cls.frequency);
  const weekSuffix =
    cls.frequency === "week_a" ? " (Semana A)" : cls.frequency === "week_b" ? " (Semana B)" : "";

  return (
    <div
      className={`w-full rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex transition-[color,background-color,border-color,opacity] duration-120 ease-out ${
        card.isPast && card.action !== "attendance" ? "opacity-60" : ""
      } ${getClassCardClasses({ isPractice, isFortnightly })}`}
    >
      {!isFortnightly ? (
        <div className={`w-[3px] shrink-0 ${isPractice ? "bg-practice" : "bg-theory"}`} aria-hidden="true" />
      ) : null}
      <div className="flex-1 min-w-0 flex flex-col">
        <button
          type="button"
          onClick={onOpen}
          className="p-page-margin flex-1 text-left flex flex-col gap-sm min-w-0 rounded-lg transition-transform duration-120 ease-out active:scale-[0.99] motion-reduce:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
        >
          <div className="flex items-center justify-between gap-sm">
            <span className="inline-flex items-center gap-xs font-label text-label-md text-on-surface-secondary tabular-nums">
              {cls.startTime} – {cls.endTime}
              {card.attendanceStatus ? <AttendanceMark status={card.attendanceStatus} /> : null}
            </span>
            <span
              className={`inline-flex items-center px-sm py-xs rounded-full font-label text-label-sm ${getClassBadgeClasses(
                isPractice,
                isFortnightly,
              )}`}
            >
              {freqLabel}
            </span>
          </div>

          <div className="flex flex-col gap-xs min-w-0">
            <h3 className="font-title text-title-md text-on-surface line-clamp-2 break-words">
              {subject?.name ?? "Disciplina"}
            </h3>
            <p className="font-label text-label-sm text-on-surface-secondary uppercase tracking-wider truncate">
              {cls.groupLabel} • {freqLabel}
              {weekSuffix}
            </p>
          </div>

          <div className="flex flex-col gap-xs pt-xs border-t border-outline">
            <div className="flex items-center gap-xs text-on-surface-secondary">
              <MapPin className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="font-body text-body-md text-on-surface-secondary truncate">
                {location?.name ?? cls.roomOrObs}
              </span>
            </div>
            <div className="flex items-center gap-xs text-on-surface-secondary">
              <User className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="font-body text-body-md text-on-surface-secondary truncate">Prof. {prof}</span>
            </div>
          </div>
        </button>
        {card.action ? (
          <div className="px-page-margin pb-page-margin">
            <ClassCardActionBar
              action={card.action}
              size="comfortable"
              subjectName={subject?.name ?? "Disciplina"}
              locationLink={card.locationLink}
              onSetAttendance={onSetAttendance}
              onCreateFieldNote={onCreateFieldNote}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
