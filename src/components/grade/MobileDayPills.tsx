import { SlidingPill } from "../MotionPrimitives";
import { formatShortPtDate, getWeekdayName, getWeekdayShortLabel } from "../../lib/dateUtils";
import { getDayOfMonth } from "../../lib/weekGridEngine";
import type { ClassSession, DayOfWeek, Exam } from "../../types/domain";
import { GRADE_DAYS } from "./gradeConstants";

interface MobileDayPillsProps {
  selectedDay: DayOfWeek;
  weekDateKeys: readonly string[];
  todayKey: string;
  examsByDate: ReadonlyMap<string, Exam[]>;
  classesByDay: Record<DayOfWeek, ClassSession[]>;
  onSelectDay: (day: DayOfWeek) => void;
}

/** Mon–Fri day tabs with date, class load dots and an exam marker (mobile). */
export function MobileDayPills({
  selectedDay,
  weekDateKeys,
  todayKey,
  examsByDate,
  classesByDay,
  onSelectDay,
}: MobileDayPillsProps) {
  return (
    <div role="tablist" aria-label="Dias da semana" className="grid grid-cols-5 gap-sm">
      {GRADE_DAYS.map((day, idx) => {
        const selected = selectedDay === day;
        const dateKey = weekDateKeys[idx];
        const isToday = dateKey === todayKey;
        const hasExam = (examsByDate.get(dateKey)?.length ?? 0) > 0;
        const dayClasses = classesByDay[day];
        const loadDots = dayClasses.slice(0, 4);
        return (
          <button
            key={day}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-label={`${getWeekdayName(day)}, ${formatShortPtDate(dateKey)}${isToday ? " (hoje)" : ""}${hasExam ? ", com prova" : ""}, ${dayClasses.length === 0 ? "sem aulas" : dayClasses.length === 1 ? "1 aula" : `${dayClasses.length} aulas`}`}
            onClick={() => onSelectDay(day)}
            className={`relative py-xs min-h-[60px] rounded-md flex flex-col items-center justify-center gap-[2px] transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              selected
                ? "z-10 border border-transparent text-on-primary"
                : isToday
                  ? "bg-primary-container border border-primary/40 text-primary hover:bg-surface-subtle"
                  : "bg-surface-card border border-outline text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface"
            }`}
          >
            {selected ? (
              <SlidingPill
                layoutId="schedule-day-pill"
                className="-inset-px rounded-md bg-primary shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
              />
            ) : null}
            <span className="relative font-label text-label-sm uppercase tracking-wider">
              {getWeekdayShortLabel(day)}
            </span>
            <span
              className={`relative font-title text-title-md tabular-nums ${
                selected ? "text-on-primary" : isToday ? "text-primary" : "text-on-surface"
              }`}
            >
              {getDayOfMonth(dateKey)}
            </span>
            <span className="relative flex items-center gap-[3px] h-1.5" aria-hidden="true">
              {loadDots.map((cls) => (
                <span
                  key={cls.id}
                  className={`w-1 h-1 rounded-full ${
                    selected
                      ? "bg-on-primary/80"
                      : cls.classType === "practice"
                        ? "bg-practice"
                        : "bg-theory"
                  }`}
                />
              ))}
            </span>
            {hasExam ? (
              <span
                className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full ${
                  selected ? "bg-on-primary" : "bg-warning"
                }`}
                aria-hidden="true"
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
