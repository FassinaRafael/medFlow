import type { ReactNode, Ref } from "react";
import { getWeekdayShortLabel } from "../../lib/dateUtils";
import type { TimeAxis } from "../../lib/timeAxisEngine";
import { getDayOfMonth } from "../../lib/weekGridEngine";
import type { DayOfWeek, Exam } from "../../types/domain";
import { ExamChip } from "./ExamChip";
import { GRADE_DAYS } from "./gradeConstants";

interface DesktopWeekGridProps {
  /** Changes with the viewed week so the columns remount and replay their entrance. */
  weekKey: string;
  weekDateKeys: readonly string[];
  todayKey: string;
  parityShortLabel: string;
  parityLongLabel: string;
  examsByDate: ReadonlyMap<string, Exam[]>;
  getSubjectName: (subjectId: string) => string | undefined;
  isReadOnly: boolean;
  onOpenExam: (exam: Exam) => void;
  timeAxis: TimeAxis;
  /** Px offset of the "now" line, or null when today is not in view. */
  nowLineOffset: number | null;
  nowLabel: string;
  nowLineRef: Ref<HTMLDivElement>;
  renderColumn: (day: DayOfWeek, columnIndex: number, dateKey: string) => ReactNode;
}

/**
 * Card of the desktop weekly grid: day header with dates, "Dia todo" row for exams,
 * hour axis, hour lines and the "now" line. Column contents come from `renderColumn`.
 */
export function DesktopWeekGrid({
  weekKey,
  weekDateKeys,
  todayKey,
  parityShortLabel,
  parityLongLabel,
  examsByDate,
  getSubjectName,
  isReadOnly,
  onOpenExam,
  timeAxis,
  nowLineOffset,
  nowLabel,
  nowLineRef,
  renderColumn,
}: DesktopWeekGridProps) {
  const gridTotalHeight = timeAxis.totalHeight;
  const todayIndex = weekDateKeys.indexOf(todayKey);

  return (
    <div className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col">
      {/* Cabeçalho das Colunas: chip da semana + dia com data */}
      <div className="flex border-b border-outline">
        <div className="w-[56px] shrink-0 flex items-end justify-center pb-sm border-r border-outline/70 bg-surface">
          <span
            title={parityLongLabel}
            className="px-1.5 py-[2px] rounded-full border border-outline bg-surface-card font-label text-[10px] leading-[13px] text-on-surface-secondary uppercase tracking-wider whitespace-nowrap"
          >
            {parityShortLabel}
          </span>
        </div>
        <div className="flex-1 grid grid-cols-5 min-w-0">
          {GRADE_DAYS.map((day, idx) => {
            const dateKey = weekDateKeys[idx];
            const isToday = dateKey === todayKey;
            return (
              <div
                key={day}
                className={`relative flex flex-col items-center gap-[2px] pt-sm pb-sm ${
                  isToday ? "bg-primary-container/40" : ""
                }`}
              >
                <span
                  className={`font-title text-[22px] leading-[26px] font-semibold tabular-nums ${
                    isToday ? "text-primary" : "text-on-surface"
                  }`}
                >
                  {getDayOfMonth(dateKey)}
                </span>
                <span
                  className={`font-label text-label-sm uppercase tracking-wider ${
                    isToday ? "text-primary" : "text-on-surface-secondary"
                  }`}
                >
                  {getWeekdayShortLabel(day)}
                  {isToday ? <span className="sr-only"> (hoje)</span> : null}
                </span>
                {isToday ? (
                  <span className="absolute left-0 right-0 -bottom-px h-[2px] bg-primary" aria-hidden="true" />
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* Linha "Dia todo": provas da semana */}
      <div className="flex border-b border-outline">
        <div className="w-[56px] shrink-0 flex items-center justify-end pr-2 border-r border-outline/70 bg-surface font-label text-[10px] leading-[13px] text-on-surface-secondary text-right">
          Dia todo
        </div>
        <div className="flex-1 grid grid-cols-5 divide-x divide-outline/60 min-w-0">
          {GRADE_DAYS.map((day, idx) => {
            const dateKey = weekDateKeys[idx];
            const dayExams = examsByDate.get(dateKey) ?? [];
            return (
              <div
                key={day}
                className={`min-w-0 min-h-[36px] p-1 flex flex-col gap-1 ${
                  dateKey === todayKey ? "bg-primary-container/40" : ""
                }`}
              >
                {dayExams.map((exam) => (
                  <ExamChip
                    key={exam.id}
                    exam={exam}
                    subjectName={getSubjectName(exam.subjectId)}
                    readOnly={isReadOnly}
                    onOpen={onOpenExam}
                    size="compact"
                  />
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {/* Corpo da Grade por Horário */}
      <div className="flex">
        {/* Eixo de Horas à Esquerda */}
        <div
          className="w-[56px] shrink-0 relative bg-surface border-r border-outline/70 select-none"
          style={{ height: `${gridTotalHeight}px` }}
        >
          {timeAxis.rows.map((row) => (
            <div
              key={row.hour}
              className={`absolute left-0 right-0 pr-2 text-right font-label tabular-nums ${
                nowLineOffset !== null && Math.abs(row.top + 10 - nowLineOffset) < 14 ? "opacity-0" : ""
              } ${
                row.collapsed
                  ? "text-[10px] leading-[13px] text-on-surface-muted"
                  : "text-label-sm text-on-surface-secondary"
              }`}
              style={{ top: `${row.top + (row.collapsed ? 3 : 4)}px` }}
            >
              {String(row.hour).padStart(2, "0")}:00
            </div>
          ))}
          {nowLineOffset !== null ? (
            <div
              className="absolute right-1 z-10 -translate-y-1/2 px-1 py-[1px] rounded-sm bg-primary text-on-primary font-label text-[10px] leading-[13px] tabular-nums"
              style={{ top: `${nowLineOffset}px` }}
              aria-hidden="true"
            >
              {nowLabel}
            </div>
          ) : null}
        </div>

        {/* 5 Colunas dos Dias com Linhas Horizontais por Hora */}
        <div
          className="flex-1 grid grid-cols-5 divide-x divide-outline/60 relative min-w-0"
          style={{ height: `${gridTotalHeight}px` }}
        >
          {/* Fundo da coluna de hoje + linhas horizontais sutis de hora em hora */}
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            {todayIndex >= 0 ? (
              <div
                className="absolute inset-y-0 w-1/5 bg-primary-container/40"
                style={{ left: `${todayIndex * 20}%` }}
              />
            ) : null}
            {timeAxis.rows.map((row, idx) => (
              <div
                key={row.hour}
                className={`absolute left-0 right-0 ${idx === 0 ? "" : "border-t border-outline/60"} ${
                  row.collapsed ? "bg-surface-subtle/70" : ""
                }`}
                style={{ top: `${row.top}px`, height: `${row.height}px` }}
              />
            ))}
          </div>

          {GRADE_DAYS.map((day, columnIndex) => {
            const dateKey = weekDateKeys[columnIndex];
            return (
              <div key={`${weekKey}-${day}`} className="relative h-full min-w-0">
                {/* Linha do horário atual */}
                {dateKey === todayKey && nowLineOffset !== null ? (
                  <div
                    ref={nowLineRef}
                    role="img"
                    aria-label={`Agora, ${nowLabel}`}
                    className="pointer-events-none absolute left-0 right-0 z-20 h-0 border-t-2 border-primary"
                    style={{ top: `${nowLineOffset}px` }}
                  >
                    <span className="absolute -left-[5px] -top-[6px] w-[10px] h-[10px] rounded-full bg-primary" />
                  </div>
                ) : null}
                {renderColumn(day, columnIndex, dateKey)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
