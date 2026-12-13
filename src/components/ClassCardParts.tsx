import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { m } from "motion/react";
import {
  CheckCircle2,
  MapPin,
  Navigation,
  NotebookPen,
  User,
  Users,
  XCircle,
} from "lucide-react";
import type { ClassCardAction, WindowOccupancySummary } from "../lib/classCardEngine";
import { EASE_CLINICAL } from "../lib/motion";
import type { AttendanceStatus } from "../types/domain";

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

interface ClassCardActionBarProps {
  action: ClassCardAction;
  size: "compact" | "comfortable";
  subjectName: string;
  locationLink: string | null;
  onSetAttendance: (status: AttendanceStatus) => void;
  onCreateFieldNote: () => void;
}

/** The one contextual shortcut of a class card (attendance, field note or directions). */
export function ClassCardActionBar({
  action,
  size,
  subjectName,
  locationLink,
  onSetAttendance,
  onCreateFieldNote,
}: ClassCardActionBarProps) {
  const compact = size === "compact";
  const button = `inline-flex items-center justify-center gap-1 rounded-md border font-label transition-colors duration-120 ease-out ${focusRing} ${
    compact ? "h-7 px-1.5 text-[11px] leading-[14px]" : "min-h-[40px] px-md text-label-md"
  }`;
  const icon = compact ? "w-3 h-3 shrink-0" : "w-3.5 h-3.5 shrink-0";

  if (action === "attendance" && compact) {
    const iconButton = `inline-flex items-center justify-center w-7 h-7 shrink-0 rounded-md border border-outline bg-surface-card transition-colors duration-120 ease-out ${focusRing}`;
    return (
      <div className="flex items-center gap-1 min-w-0" role="group" aria-label={`Frequência de ${subjectName}`}>
        <span className="flex-1 min-w-0 font-label text-[11px] leading-[14px] text-on-surface-secondary truncate">
          Chamada
        </span>
        <button
          type="button"
          onClick={() => onSetAttendance("present")}
          aria-label="Presente"
          title="Presente"
          className={`${iconButton} text-on-primary-container hover:bg-primary-container`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onSetAttendance("absent")}
          aria-label="Falta"
          title="Falta"
          className={`${iconButton} text-error hover:bg-error-container`}
        >
          <XCircle className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    );
  }

  if (action === "attendance") {
    return (
      <div className="flex items-center gap-1 min-w-0" role="group" aria-label={`Frequência de ${subjectName}`}>
        <button
          type="button"
          onClick={() => onSetAttendance("present")}
          className={`${button} flex-1 min-w-0 bg-surface-card border-outline text-on-primary-container hover:bg-primary-container`}
        >
          <CheckCircle2 className={icon} strokeWidth={1.75} aria-hidden="true" />
          <span className="truncate">Presente</span>
        </button>
        <button
          type="button"
          onClick={() => onSetAttendance("absent")}
          className={`${button} flex-1 min-w-0 bg-surface-card border-outline text-error hover:bg-error-container`}
        >
          <XCircle className={icon} strokeWidth={1.75} aria-hidden="true" />
          <span className="truncate">Falta</span>
        </button>
      </div>
    );
  }

  if (action === "field_note") {
    return (
      <button
        type="button"
        onClick={onCreateFieldNote}
        className={`${button} w-full bg-surface-card border-outline text-primary hover:bg-primary-container`}
      >
        <NotebookPen className={icon} strokeWidth={1.75} aria-hidden="true" />
        <span className="truncate">Nota de campo</span>
      </button>
    );
  }

  if (!locationLink) return null;
  return (
    <a
      href={locationLink}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Ver local de ${subjectName} no mapa (abre em nova aba)`}
      className={`${button} w-full bg-surface-card border-outline text-primary hover:bg-primary-container`}
    >
      <Navigation className={icon} strokeWidth={1.75} aria-hidden="true" />
      <span className="truncate">Ver local</span>
    </a>
  );
}

/** Small present/absent marker for a class occurrence. */
export function AttendanceMark({ status, withLabel = false }: { status: AttendanceStatus; withLabel?: boolean }) {
  const isPresent = status === "present";
  const Icon = isPresent ? CheckCircle2 : XCircle;
  const label = isPresent ? "Presente" : "Falta";
  if (!withLabel) {
    return (
      <span
        title={label}
        className={`inline-flex shrink-0 ${isPresent ? "text-on-primary-container" : "text-error"}`}
      >
        <Icon className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
        <span className="sr-only">{label}</span>
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-xs px-sm py-xs rounded-full font-label text-label-sm ${
        isPresent ? "bg-primary-container text-on-primary-container" : "bg-error-container text-error"
      }`}
    >
      <Icon className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      {label}
    </span>
  );
}

/** Fill bar for how much of a free window is already planned. */
export function OccupancyBar({ summary, className = "" }: { summary: WindowOccupancySummary; className?: string }) {
  return (
    <div className={`flex flex-col gap-1 min-w-0 ${className}`}>
      <div
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={summary.percent}
        aria-label={`Janela ${summary.percent}% planejada`}
        className="h-1 w-full rounded-full bg-outline/70 overflow-hidden"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-180 ease-out"
          style={{ width: `${summary.percent}%` }}
        />
      </div>
      <span className="font-label text-label-sm text-on-surface-secondary tabular-nums truncate">
        {summary.label}
      </span>
    </div>
  );
}

export interface ClassPreviewData {
  subjectName: string;
  whenLabel: string;
  typeLabel: string;
  groupLabel: string;
  locationName: string;
  locationAddress: string;
  professor: string;
  attendanceStatus: AttendanceStatus | null;
  allowanceLabel: string;
  allowanceVariant: "neutral" | "warning" | "error";
  absencesLabel: string;
}

interface PreviewState {
  id: string;
  data: ClassPreviewData;
  rect: DOMRect;
}

const PREVIEW_WIDTH = 288;
const OPEN_DELAY_MS = 350;

/**
 * Hover/focus preview for class cards on desktop. Returns props to spread on the
 * card and the floating element to render once.
 */
export function useClassHoverPreview(enabled: boolean) {
  const [state, setState] = useState<PreviewState | null>(null);
  const timerRef = useRef<number | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const close = useCallback(() => {
    clearTimer();
    setState(null);
  }, []);

  useEffect(() => {
    if (!enabled) close();
  }, [enabled, close]);

  useEffect(() => {
    if (!state) return;
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [state, close]);

  useEffect(() => clearTimer, []);

  const getTriggerProps = (id: string, data: ClassPreviewData) => {
    const open = (element: HTMLElement, immediate: boolean) => {
      if (!enabled) return;
      clearTimer();
      const show = () => setState({ id, data, rect: element.getBoundingClientRect() });
      if (immediate) show();
      else timerRef.current = window.setTimeout(show, OPEN_DELAY_MS);
    };
    return {
      onMouseEnter: (event: React.MouseEvent<HTMLElement>) => open(event.currentTarget, false),
      onMouseLeave: close,
      onFocus: (event: React.FocusEvent<HTMLElement>) => {
        if (event.target.matches(":focus-visible")) open(event.currentTarget, true);
      },
      onBlur: close,
      "aria-describedby": state?.id === id ? `class-preview-${id}` : undefined,
    };
  };

  const preview =
    state && typeof document !== "undefined"
      ? createPortal(<ClassPreviewCard state={state} />, document.body)
      : null;

  return { getTriggerProps, preview, closePreview: close };
}

function ClassPreviewCard({ state }: { state: PreviewState }) {
  const { rect, data, id } = state;
  const gap = 8;
  const fitsRight = rect.right + gap + PREVIEW_WIDTH <= window.innerWidth - gap;
  const left = fitsRight ? rect.right + gap : Math.max(gap, rect.left - gap - PREVIEW_WIDTH);
  const top = Math.min(Math.max(gap, rect.top), window.innerHeight - 240);
  const allowanceTone =
    data.allowanceVariant === "error"
      ? "text-error"
      : data.allowanceVariant === "warning"
        ? "text-warning"
        : "text-on-surface-secondary";

  return (
    <m.div
      id={`class-preview-${id}`}
      role="tooltip"
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.14, ease: EASE_CLINICAL }}
      style={{ left, top, width: PREVIEW_WIDTH }}
      className="pointer-events-none fixed z-50 bg-surface-card border border-outline rounded-lg shadow-[0_16px_40px_rgba(15,23,42,0.16)] p-md flex flex-col gap-sm"
    >
      <div className="flex flex-col gap-[2px]">
        <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">{data.whenLabel}</span>
        <span className="font-title text-title-md text-on-surface">{data.subjectName}</span>
        <span className="font-label text-label-sm text-on-surface-secondary uppercase tracking-wider">
          {data.typeLabel}
        </span>
      </div>
      <ul className="flex flex-col gap-xs pt-sm border-t border-outline">
        <PreviewRow icon={<MapPin className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />}>
          <span className="text-on-surface">{data.locationName}</span>
          {data.locationAddress ? (
            <span className="block text-on-surface-secondary">{data.locationAddress}</span>
          ) : null}
        </PreviewRow>
        <PreviewRow icon={<User className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />}>
          Prof. {data.professor}
        </PreviewRow>
        {data.groupLabel ? (
          <PreviewRow icon={<Users className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />}>
            {data.groupLabel}
          </PreviewRow>
        ) : null}
      </ul>
      <div className="flex items-center justify-between gap-sm pt-sm border-t border-outline">
        <div className="flex flex-col min-w-0">
          <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">{data.absencesLabel}</span>
          <span className={`font-label text-label-sm ${allowanceTone}`}>{data.allowanceLabel}</span>
        </div>
        {data.attendanceStatus ? <AttendanceMark status={data.attendanceStatus} withLabel /> : null}
      </div>
    </m.div>
  );
}

function PreviewRow({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-xs font-body text-body-md text-on-surface-secondary min-w-0">
      <span className="mt-[2px] shrink-0">{icon}</span>
      <span className="min-w-0 break-words">{children}</span>
    </li>
  );
}
