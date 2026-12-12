import { Check, CheckCircle2, ClipboardList, Clock, History, MapPin, Navigation, NotebookPen, Pencil, User, X, XCircle } from "lucide-react";
import type { SubjectAttendanceStats } from "../lib/attendanceEngine";
import { formatShortPtDate, getIsoWeekday, getWeekdayMediumName, parseDateKey } from "../lib/dateUtils";
import type { AttendanceStatus, ClassSession, DayOfWeek, PracticeLocation, Subject } from "../types/domain";
import { useRetainedValue } from "../hooks/useRetainedValue";
import { AdaptivePanel } from "./AdaptivePanel";
import { SlidingPill } from "./MotionPrimitives";

interface ClassDetailSheetProps {
  classSession: ClassSession | null;
  dateKey: string;
  subject: Subject | undefined;
  location: PracticeLocation | undefined;
  checkedItems: string[];
  attendanceStatus?: AttendanceStatus | null;
  attendanceStats?: SubjectAttendanceStats;
  isReadOnly: boolean;
  onClose: () => void;
  onEdit: (cls: ClassSession) => void;
  onToggleChecklistItem: (item: string) => void;
  onSetAttendance?: (status: AttendanceStatus | null) => Promise<void>;
  onOpenAttendanceHistory?: (subjectId: string) => void;
  onCreateFieldNote?: (cls: ClassSession) => void;
}

function getFrequencyBadgeLabel(cls: ClassSession): string {
  const typePrefix = cls.classType === "practice" ? "PRÁTICA" : "TEÓRICA";
  if (cls.frequency === "week_a") return `${typePrefix} QUINZENAL • SEMANA A`;
  if (cls.frequency === "week_b") return `${typePrefix} QUINZENAL • SEMANA B`;
  return `${typePrefix} SEMANAL • ${cls.groupLabel}`;
}

export function ClassDetailSheet({
  classSession: classSessionProp,
  dateKey: dateKeyProp,
  subject: subjectProp,
  location: locationProp,
  checkedItems: checkedItemsProp,
  attendanceStatus: attendanceStatusProp = null,
  attendanceStats: attendanceStatsProp,
  isReadOnly,
  onClose,
  onEdit,
  onToggleChecklistItem,
  onSetAttendance,
  onOpenAttendanceHistory,
  onCreateFieldNote,
}: ClassDetailSheetProps) {
  const open = Boolean(classSessionProp);
  // Keep the last shown occurrence while the exit animation runs.
  const retained = useRetainedValue(
    open
      ? {
          classSession: classSessionProp as ClassSession,
          dateKey: dateKeyProp,
          subject: subjectProp,
          location: locationProp,
          checkedItems: checkedItemsProp,
          attendanceStatus: attendanceStatusProp,
          attendanceStats: attendanceStatsProp,
        }
      : null,
  );
  if (!retained) return null;
  const {
    classSession,
    dateKey,
    subject,
    location,
    checkedItems,
    attendanceStatus,
    attendanceStats,
  } = retained;

  const isoDay = getIsoWeekday(parseDateKey(dateKey));
  const weekdayLabel =
    isoDay <= 5 ? getWeekdayMediumName(isoDay as DayOfWeek) : isoDay === 6 ? "Sáb" : "Dom";
  const occurrenceDateLabel = `${weekdayLabel}, ${formatShortPtDate(dateKey)}`;

  const isPractice = classSession.classType === "practice";
  const professorName =
    classSession.professorOverride?.trim() || subject?.professor || "Professor(a) não informado(a)";
  const locationTitle = location?.name || classSession.roomOrObs || "Sala de aula";
  const checklist = location?.defaultChecklist ?? [];
  const checkedCount = checklist.filter((item) => checkedItems.includes(item)).length;

  return (
    <AdaptivePanel
      open={open}
      onClose={onClose}
      labelledBy="class-sheet-title"
      contentClassName="gap-lg"
    >
      <header className="flex flex-col gap-sm shrink-0">
        <div className="flex items-center justify-between gap-sm min-w-0">
          <span
            role="status"
            className={`inline-flex items-center min-w-0 truncate px-sm py-xs rounded-full font-label text-label-sm uppercase tracking-wider ${
              isPractice
                ? "bg-practice-container text-on-practice-container"
                : "bg-theory-container text-theory"
            }`}
          >
            {getFrequencyBadgeLabel(classSession)}
          </span>

          <div className="flex items-center gap-xs shrink-0">
            {!isReadOnly ? (
              <button
                type="button"
                onClick={() => onEdit(classSession)}
                aria-label="Editar aula"
                className="inline-flex items-center justify-center w-10 h-10 lg:w-8 lg:h-8 bg-surface-card text-on-surface-secondary border border-outline rounded-md transition-colors duration-120 ease-out hover:bg-surface-subtle hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Pencil className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar detalhes da aula"
              className="inline-flex items-center justify-center w-10 h-10 lg:w-8 lg:h-8 bg-surface-card text-on-surface-secondary border border-outline rounded-md transition-colors duration-120 ease-out hover:bg-surface-subtle hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-xs pt-xs">
          <h2 id="class-sheet-title" className="font-headline text-headline-lg text-on-surface text-balance">
            {subject?.name ?? "Disciplina"}
          </h2>
          <div className="flex flex-wrap items-center gap-md text-on-surface-secondary">
            <div className="flex items-center gap-xs">
              <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="font-label text-label-md tabular-nums">
                {getWeekdayMediumName(classSession.dayOfWeek)}, {classSession.startTime} –{" "}
                {classSession.endTime}
              </span>
            </div>
            <span className="font-label text-label-sm uppercase tracking-wider">
              {classSession.groupLabel}
            </span>
          </div>
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain -mx-1 px-1 flex flex-col gap-lg">
      <div className="bg-surface border border-outline rounded-lg p-md flex flex-col gap-md">
        <div className="flex flex-col gap-xs">
          <div className="flex items-center gap-xs text-on-surface">
            <MapPin
              className={`w-4 h-4 shrink-0 ${isPractice ? "text-practice" : "text-theory"}`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span className="font-title text-title-md text-on-surface">{locationTitle}</span>
          </div>
          {location?.address ? (
            <p className="font-body text-body-md text-on-surface-secondary pl-5">
              {location.address}
            </p>
          ) : null}
          <div className="flex items-center gap-xs text-on-surface-secondary pt-xs">
            <User className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="font-body text-body-md text-on-surface-secondary">
              Prof. {professorName}
            </span>
          </div>
        </div>

        {location?.mapsUrl ? (
          <a
            href={location.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-xs px-page-margin py-sm bg-primary text-on-primary rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 active:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Navigation className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Abrir rota no Google Maps</span>
          </a>
        ) : null}

        {!isReadOnly && onCreateFieldNote ? (
          <button
            type="button"
            onClick={() => onCreateFieldNote(classSession)}
            className="w-full inline-flex items-center justify-center gap-xs px-page-margin py-sm min-h-[40px] bg-surface-card border border-outline text-on-surface rounded-md font-label text-body-medium transition-colors duration-120 ease-out hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <NotebookPen className="w-4 h-4 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
            <span>{isPractice ? "Nova anotação deste campo" : "Anotar no caderno"}</span>
          </button>
        ) : null}
      </div>

      {onSetAttendance ? (
        <section aria-labelledby="attendance-heading" className="flex flex-col gap-sm">
          <div className="flex items-center justify-between gap-sm">
            <div className="flex items-center gap-xs min-w-0">
              <ClipboardList className="w-4 h-4 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <h3 id="attendance-heading" className="font-title text-title-md text-on-surface truncate">
                Frequência · {occurrenceDateLabel}
              </h3>
            </div>
            {onOpenAttendanceHistory ? (
              <button
                type="button"
                onClick={() => onOpenAttendanceHistory(classSession.subjectId)}
                className="inline-flex items-center gap-xxs font-label text-label-md text-primary hover:underline shrink-0"
              >
                <History className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Histórico</span>
              </button>
            ) : null}
          </div>

          <div
            role="radiogroup"
            aria-label={`Registro de frequência em ${occurrenceDateLabel}`}
            className="grid grid-cols-3 p-xs bg-surface-subtle border border-outline rounded-md gap-xs"
          >
            <button
              type="button"
              role="radio"
              aria-checked={attendanceStatus === "present"}
              disabled={isReadOnly}
              onClick={() => {
                if (!isReadOnly) void onSetAttendance("present");
              }}
              className={`relative isolate min-h-[40px] px-sm rounded-sm font-label text-label-md inline-flex items-center justify-center gap-xs transition-colors duration-120 ease-out disabled:opacity-60 ${
                attendanceStatus === "present"
                  ? "text-on-primary-container"
                  : "text-on-surface-secondary hover:text-on-surface"
              }`}
            >
              {attendanceStatus === "present" ? (
                <SlidingPill
                  layoutId="class-attendance-indicator"
                  className="inset-0 -z-10 rounded-sm bg-primary-container shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                />
              ) : null}
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Presente</span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={attendanceStatus === "absent"}
              disabled={isReadOnly}
              onClick={() => {
                if (!isReadOnly) void onSetAttendance("absent");
              }}
              className={`relative isolate min-h-[40px] px-sm rounded-sm font-label text-label-md inline-flex items-center justify-center gap-xs transition-colors duration-120 ease-out disabled:opacity-60 ${
                attendanceStatus === "absent"
                  ? "text-error"
                  : "text-on-surface-secondary hover:text-on-surface"
              }`}
            >
              {attendanceStatus === "absent" ? (
                <SlidingPill
                  layoutId="class-attendance-indicator"
                  className="inset-0 -z-10 rounded-sm bg-error-container shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                />
              ) : null}
              <XCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Falta</span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={attendanceStatus === null}
              disabled={isReadOnly}
              onClick={() => {
                if (!isReadOnly) void onSetAttendance(null);
              }}
              className={`relative isolate min-h-[40px] px-sm rounded-sm font-label text-label-md inline-flex items-center justify-center transition-colors duration-120 ease-out disabled:opacity-60 ${
                attendanceStatus === null
                  ? "text-on-surface"
                  : "text-on-surface-secondary hover:text-on-surface"
              }`}
            >
              {attendanceStatus === null ? (
                <SlidingPill
                  layoutId="class-attendance-indicator"
                  className="inset-0 -z-10 rounded-sm bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                />
              ) : null}
              <span>Sem reg.</span>
            </button>
          </div>

          {attendanceStats ? (
            <div className="flex items-center justify-between gap-sm text-label-sm font-label text-on-surface-secondary">
              <span className="tabular-nums">
                Acumulado:{" "}
                <strong
                  className={
                    attendanceStats.statusVariant === "error"
                      ? "text-error"
                      : attendanceStats.statusVariant === "warning"
                        ? "text-warning"
                        : "text-on-surface"
                  }
                >
                  {attendanceStats.absences}/{attendanceStats.maxAbsences} faltas
                </strong>
              </span>
              <span className="tabular-nums">
                {attendanceStats.remaining} restante{attendanceStats.remaining === 1 ? "" : "s"}
              </span>
            </div>
          ) : null}
        </section>
      ) : null}

      {checklist.length > 0 ? (
        <section aria-labelledby="checklist-heading" className="flex flex-col gap-sm">
          <div className="flex items-center justify-between">
            <h3 id="checklist-heading" className="font-title text-title-md text-on-surface">
              Checklist antes de sair
            </h3>
            <span className="font-label text-label-md text-primary tabular-nums">
              {checkedCount}/{checklist.length}
            </span>
          </div>

          <ul className="flex flex-col gap-sm">
            {checklist.map((item) => {
              const isChecked = checkedItems.includes(item);
              return (
                <li key={item}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isChecked}
                    disabled={isReadOnly}
                    onClick={() => {
                      if (!isReadOnly) onToggleChecklistItem(item);
                    }}
                    className={`w-full bg-surface-card border border-outline rounded-md px-md py-sm min-h-[44px] flex items-center gap-md text-left transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      isReadOnly
                        ? "opacity-75 cursor-not-allowed"
                        : "hover:bg-surface-subtle"
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-sm flex items-center justify-center shrink-0 transition-colors duration-120 ease-out ${
                        isChecked
                          ? "bg-primary border border-primary"
                          : "bg-surface-card border border-outline-dashed"
                      }`}
                    >
                      {isChecked ? (
                        <Check
                          className="w-3.5 h-3.5 text-on-primary"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      ) : null}
                    </span>
                    <span
                      className={`font-body text-body-md ${
                        isChecked
                          ? "text-on-surface-secondary line-through"
                          : "text-on-surface"
                      }`}
                    >
                      {item}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <p className="font-body text-body-md text-on-surface-secondary">
          Observação:{" "}
          {classSession.roomOrObs ||
            (isPractice ? "Local de prática não definido." : "Aula teórica em sala padrão.")}
        </p>
      )}
      </div>
    </AdaptivePanel>
  );
}
