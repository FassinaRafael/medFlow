import type { CSSProperties, FocusEventHandler, MouseEventHandler } from "react";
import { MapPin, User } from "lucide-react";
import { AttendanceMark, ClassCardActionBar } from "../ClassCardParts";
import {
  getClassBadgeClasses,
  getClassCardClasses,
  isFortnightlyClass,
} from "../../lib/classCardStyles";
import { timeToMinutes } from "../../lib/dateUtils";
import type {
  AttendanceStatus,
  ClassSession,
  PracticeLocation,
  Subject,
} from "../../types/domain";
import type { ClassCardState } from "./gradeConstants";

/** Hover/focus wiring from `useClassHoverPreview().getTriggerProps`. */
export interface ClassPreviewTriggerProps {
  onMouseEnter: MouseEventHandler<HTMLElement>;
  onMouseLeave: () => void;
  onFocus: FocusEventHandler<HTMLElement>;
  onBlur: () => void;
  "aria-describedby": string | undefined;
}

interface DesktopClassCardProps {
  cls: ClassSession;
  subject: Subject | undefined;
  location: PracticeLocation | undefined;
  card: ClassCardState;
  isSelected: boolean;
  topPx: number;
  heightPx: number;
  enterStyle: CSSProperties;
  previewProps: ClassPreviewTriggerProps;
  onOpen: () => void;
  onSetAttendance: (status: AttendanceStatus) => void;
  onCreateFieldNote: () => void;
}

/** Class placed at its exact time on the desktop weekly grid; content adapts to its height. */
export function DesktopClassCard({
  cls,
  subject,
  location,
  card,
  isSelected,
  topPx,
  heightPx,
  enterStyle,
  previewProps,
  onOpen,
  onSetAttendance,
  onCreateFieldNote,
}: DesktopClassCardProps) {
  const isPractice = cls.classType === "practice";
  const isFortnightly = isFortnightlyClass(cls.frequency);
  const durationMinutes = Math.max(30, timeToMinutes(cls.endTime) - timeToMinutes(cls.startTime));
  const isCompact = durationMinutes <= 75;
  const badgeHint =
    cls.frequency === "week_a" || cls.frequency === "week_b"
      ? "Quinzenal"
      : cls.groupLabel !== "TODOS"
        ? cls.groupLabel
        : null;
  const prof = cls.professorOverride || subject?.professor || "A definir";
  const showAction = card.action !== null && heightPx >= 120;
  const { onMouseEnter, onMouseLeave, onFocus, onBlur, ...describedBy } = previewProps;

  return (
    <div
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{ top: `${topPx}px`, height: `${heightPx}px`, ...enterStyle }}
      className={`grid-card-enter absolute left-1.5 right-1.5 rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex transition-[color,background-color,border-color,opacity,transform] duration-120 ease-out ${
        card.isPast && !isSelected && card.action !== "attendance" ? "opacity-60 hover:opacity-100" : ""
      } ${getClassCardClasses({ isPractice, isFortnightly, isSelected })}`}
    >
      {!isFortnightly ? (
        <div className={`w-[3px] shrink-0 ${isPractice ? "bg-practice" : "bg-theory"}`} aria-hidden="true" />
      ) : null}

      <div className="flex-1 min-w-0 flex flex-col">
        <button
          type="button"
          onClick={onOpen}
          onFocus={onFocus}
          onBlur={onBlur}
          {...describedBy}
          className={`${
            isCompact ? "p-1.5 gap-[2px]" : "p-2.5 gap-xs"
          } flex-1 min-h-0 text-left flex flex-col justify-between min-w-0 overflow-hidden rounded-lg transition-transform duration-120 ease-out active:scale-[0.99] motion-reduce:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary`}
        >
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-x-1 gap-y-0.5 flex-wrap">
              <span
                className={`font-label tabular-nums shrink-0 whitespace-nowrap ${
                  isCompact ? "text-[11px] leading-[14px]" : "text-label-sm"
                } ${isSelected ? "text-primary" : "text-on-surface-secondary"}`}
              >
                {cls.startTime} – {cls.endTime}
              </span>
              {card.attendanceStatus ? <AttendanceMark status={card.attendanceStatus} /> : null}
              {badgeHint ? (
                isFortnightly ? (
                  <span
                    className={`shrink-0 inline-flex items-center px-1.5 py-[1px] rounded-sm font-label text-[10px] leading-[13px] uppercase ${getClassBadgeClasses(
                      isPractice,
                      true,
                    )}`}
                  >
                    {badgeHint}
                  </span>
                ) : (
                  <span className="min-w-0 font-label text-[10px] leading-[13px] text-on-surface-secondary truncate">
                    {badgeHint}
                  </span>
                )
              ) : null}
            </div>

            <h3
              className={`font-title text-on-surface break-words ${
                isCompact
                  ? "text-[13px] leading-[16px] truncate mt-0.5"
                  : showAction && durationMinutes < 150
                    ? "text-title-md truncate mt-xs"
                    : "text-title-md line-clamp-2 mt-xs"
              }`}
            >
              {subject?.name ?? "Disciplina"}
            </h3>

            {durationMinutes >= 120 && cls.groupLabel && (!showAction || durationMinutes >= 150) ? (
              <span
                className={`inline-flex items-center mt-1 px-1.5 py-[1px] rounded font-label text-[10px] leading-[13px] uppercase ${
                  isPractice ? "bg-practice-container text-on-practice-container" : "bg-theory-container text-theory"
                }`}
              >
                {cls.groupLabel}
              </span>
            ) : null}
          </div>

          <div className="flex flex-col gap-[2px] min-w-0">
            <div className="flex items-center gap-1 min-w-0">
              {durationMinutes >= 120 ? (
                <MapPin
                  className={`w-3 h-3 shrink-0 ${isPractice ? "text-on-practice-container" : "text-theory"}`}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              ) : null}
              <span
                className={`font-label truncate ${
                  isCompact ? "text-[11px] leading-[14px]" : "text-label-sm"
                } ${isPractice ? "text-on-practice-container" : "text-theory"}`}
              >
                {location?.name ?? cls.roomOrObs}
              </span>
            </div>
            {durationMinutes >= (showAction ? 210 : 180) ? (
              <div className="flex items-center gap-1 min-w-0 text-on-surface-secondary">
                <User className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="font-label text-label-sm truncate">{prof}</span>
              </div>
            ) : null}
          </div>
        </button>
        {showAction && card.action ? (
          <div className="shrink-0 px-1.5 pb-1.5">
            <ClassCardActionBar
              action={card.action}
              size="compact"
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
