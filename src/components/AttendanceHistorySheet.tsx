import { useEffect, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, ClipboardCheck, Trash2, X, XCircle } from "lucide-react";
import { computeSubjectAttendanceStats, sortAttendanceHistory } from "../lib/attendanceEngine";
import { formatShortPtDate, getIsoWeekday, getWeekdayMediumName, parseDateKey } from "../lib/dateUtils";
import { formatErrorMessage } from "../lib/errorUtils";
import type { AttendanceStatus, ClassAttendance, ClassSession, DayOfWeek, Subject } from "../types/domain";
import { useRetainedValue } from "../hooks/useRetainedValue";
import { AdaptivePanel } from "./AdaptivePanel";
import { AnimatedNumber } from "./AnimatedNumber";

interface AttendanceHistorySheetProps {
  open: boolean;
  subject: Subject | null;
  classes: ClassSession[];
  records: ClassAttendance[];
  readOnly?: boolean;
  onClose: () => void;
  onUpdateMaxAbsences: (subjectId: string, maxAbsences: number) => Promise<void>;
  onSetAttendance: (input: {
    semesterId: string;
    subjectId: string;
    classId: string;
    dateKey: string;
    status: AttendanceStatus | null;
  }) => Promise<void>;
}

export function AttendanceHistorySheet({
  open: openProp,
  subject: subjectProp,
  classes,
  records,
  readOnly = false,
  onClose,
  onUpdateMaxAbsences,
  onSetAttendance,
}: AttendanceHistorySheetProps) {
  const open = openProp && Boolean(subjectProp);
  // Keep the last subject while the exit animation runs.
  const subject = useRetainedValue(open ? subjectProp : null);
  const [limitDraft, setLimitDraft] = useState("6");
  const [savingLimit, setSavingLimit] = useState(false);
  const [busyRecordId, setBusyRecordId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const subjectRecords = subject
    ? sortAttendanceHistory(records.filter((r) => r.subjectId === subject.id))
    : [];
  const stats = computeSubjectAttendanceStats(subject ?? undefined, subjectRecords);
  const classMap = new Map(classes.map((c) => [c.id, c]));

  useEffect(() => {
    if (!open || !subject) return;
    setLimitDraft(String(stats.maxAbsences));
    setError(null);
    setSavedFeedback(false);
  }, [open, subject?.id, stats.maxAbsences]);

  if (!subject) return null;

  const handleSaveLimit = async (): Promise<void> => {
    if (readOnly) return;
    const parsed = Math.max(1, Math.min(60, Number.parseInt(limitDraft, 10) || stats.maxAbsences));
    setLimitDraft(String(parsed));
    if (parsed === stats.maxAbsences) return;
    setSavingLimit(true);
    setError(null);
    try {
      await onUpdateMaxAbsences(subject.id, parsed);
      setSavedFeedback(true);
      window.setTimeout(() => setSavedFeedback(false), 1800);
    } catch (err) {
      setError(formatErrorMessage(err, "Erro ao atualizar limite de faltas."));
    } finally {
      setSavingLimit(false);
    }
  };

  const handleToggleRecord = async (
    record: ClassAttendance,
    nextStatus: AttendanceStatus | null,
  ): Promise<void> => {
    if (readOnly) return;
    setBusyRecordId(record.id);
    setError(null);
    try {
      await onSetAttendance({
        semesterId: record.semesterId,
        subjectId: record.subjectId,
        classId: record.classId,
        dateKey: record.dateKey,
        status: nextStatus,
      });
    } catch (err) {
      setError(formatErrorMessage(err, "Erro ao atualizar frequência."));
    } finally {
      setBusyRecordId(null);
    }
  };

  const statusToneClass =
    stats.statusVariant === "error"
      ? "bg-error-container text-error border-error/25"
      : stats.statusVariant === "warning"
        ? "bg-warning-container text-warning border-warning/25"
        : "bg-surface-subtle text-on-surface border-outline";

  return (
    <AdaptivePanel
      open={open}
      onClose={onClose}
      labelledBy="attendance-history-title"
      drawerWidthClass="lg:w-[440px]"
    >
      <header className="px-page-margin py-md lg:px-lg border-b border-outline flex items-start justify-between gap-sm shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-xs text-primary mb-xxs">
            <ClipboardCheck className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="font-label text-label-sm uppercase tracking-[0.04em]">
              Controle de frequência
            </span>
          </div>
          <h2
            id="attendance-history-title"
            className="font-title text-title-md text-on-surface truncate"
          >
            {subject.name}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar histórico de frequência"
          className="p-2 -mr-2 rounded-md text-on-surface-secondary hover:bg-surface-subtle shrink-0"
        >
          <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto px-page-margin py-md lg:px-lg flex flex-col gap-md">
        {error ? (
          <p role="alert" className="px-md py-sm rounded-md bg-error-container text-error font-body text-body-md">
            {error}
          </p>
        ) : null}

        {/* KPI Summary Grid */}
        <section
          aria-label="Resumo de frequência"
          className="grid grid-cols-3 gap-sm"
        >
          <div className="bg-surface-subtle border border-outline rounded-md p-sm flex flex-col gap-xxs">
            <span className="font-label text-label-sm text-on-surface-secondary">Presenças</span>
            <span className="font-title text-title-md text-on-surface tabular-nums">
              <AnimatedNumber value={stats.presences} />
            </span>
          </div>
          <div className={`border rounded-md p-sm flex flex-col gap-xxs ${statusToneClass}`}>
            <span className="font-label text-label-sm">Faltas</span>
            <span className="font-title text-title-md tabular-nums">
              <AnimatedNumber value={stats.absences} />/{stats.maxAbsences}
            </span>
          </div>
          <div className="bg-surface-subtle border border-outline rounded-md p-sm flex flex-col gap-xxs">
            <span className="font-label text-label-sm text-on-surface-secondary">Saldo</span>
            <span className="font-title text-title-md text-on-surface tabular-nums">
              <AnimatedNumber value={stats.remaining} /> rest.
            </span>
          </div>
        </section>

        {stats.statusVariant !== "neutral" ? (
          <div
            role="status"
            className={`px-md py-sm rounded-md border flex items-start gap-sm font-body text-body-md ${statusToneClass}`}
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
            <span>
              {stats.statusVariant === "error"
                ? `Limite de ${stats.maxAbsences} ${stats.maxAbsences === 1 ? "falta" : "faltas"} atingido nesta disciplina.`
                : `Atenção: você já usou ${stats.usagePercent}% do limite de faltas.`}
            </span>
          </div>
        ) : null}

        {/* Max Absences Inline Editor */}
        <section
          aria-label="Limite de faltas"
          className="bg-surface-subtle border border-outline rounded-md p-md flex flex-col gap-sm"
        >
          <div className="flex items-center justify-between gap-sm">
            <label htmlFor="attendance-max-limit" className="font-label text-label-md text-on-surface">
              Limite de faltas no semestre
            </label>
            {savedFeedback ? (
              <span className="inline-flex items-center gap-xxs font-label text-label-sm text-primary">
                <Check className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                Salvo
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-sm">
            <input
              id="attendance-max-limit"
              type="number"
              min={1}
              max={60}
              disabled={readOnly || savingLimit}
              value={limitDraft}
              onChange={(e) => setLimitDraft(e.target.value)}
              onBlur={() => void handleSaveLimit()}
              className="w-24 px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none disabled:opacity-50"
            />
            {!readOnly ? (
              <button
                type="button"
                disabled={savingLimit}
                onClick={() => void handleSaveLimit()}
                className="px-md py-sm min-h-[40px] rounded-md bg-surface-card border border-outline font-label text-label-md text-on-surface hover:bg-surface-subtle disabled:opacity-50"
              >
                {savingLimit ? "Salvando..." : "Atualizar"}
              </button>
            ) : null}
          </div>
        </section>

        {/* Chronological History */}
        <section aria-label="Registros cronológicos" className="flex flex-col gap-sm">
          <div className="flex items-center justify-between">
            <h3 className="font-label text-label-md text-on-surface-secondary">
              Histórico por ocorrência
            </h3>
            <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
              {subjectRecords.length} registro{subjectRecords.length === 1 ? "" : "s"}
            </span>
          </div>

          {subjectRecords.length === 0 ? (
            <div className="bg-surface-subtle border border-outline rounded-md p-md text-center">
              <p className="font-body text-body-md text-on-surface-secondary">
                Nenhuma presença ou falta registrada ainda. Toque em uma aula na aba Hoje ou Grade para marcar.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-xs">
              {subjectRecords.map((record) => {
                const cls = classMap.get(record.classId);
                const isoDay = getIsoWeekday(parseDateKey(record.dateKey));
                const weekdayLabel =
                  isoDay <= 5
                    ? getWeekdayMediumName(isoDay as DayOfWeek)
                    : isoDay === 6
                      ? "Sáb"
                      : "Dom";
                const isAbsent = record.status === "absent";
                const busy = busyRecordId === record.id;

                return (
                  <li
                    key={record.id}
                    className="bg-surface-card border border-outline rounded-md px-md py-sm flex items-center justify-between gap-sm"
                  >
                    <div className="min-w-0 flex flex-col gap-xxs">
                      <div className="flex items-center gap-xs flex-wrap">
                        <span className="font-label text-body-medium text-on-surface tabular-nums">
                          {weekdayLabel}, {formatShortPtDate(record.dateKey)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-xxs px-xs py-xxs rounded-sm font-label text-label-sm ${
                            isAbsent
                              ? "bg-error-container text-error"
                              : "bg-primary-container text-on-primary-container"
                          }`}
                        >
                          {isAbsent ? (
                            <XCircle className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          ) : (
                            <CheckCircle2 className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          )}
                          {isAbsent ? "Falta" : "Presente"}
                        </span>
                      </div>
                      {cls ? (
                        <span className="font-body text-body-md text-on-surface-secondary tabular-nums">
                          {cls.startTime}–{cls.endTime} · {cls.classType === "practice" ? "Prática" : "Teórica"}
                        </span>
                      ) : null}
                    </div>

                    {!readOnly ? (
                      <div className="flex items-center gap-xxs shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleToggleRecord(record, isAbsent ? "present" : "absent")
                          }
                          className="px-sm py-xs min-h-[36px] rounded-sm border border-outline bg-surface-subtle hover:bg-surface-card font-label text-label-sm text-on-surface disabled:opacity-50"
                        >
                          {isAbsent ? "Marcar presente" : "Marcar falta"}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleToggleRecord(record, null)}
                          aria-label="Remover registro de frequência"
                          className="p-2 min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-sm text-on-surface-secondary hover:bg-error-container hover:text-error disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </AdaptivePanel>
  );
}
