import { useCallback, useState } from "react";
import {
  CalendarPlus,
  ChevronDown,
  Layers,
  Lock,
  MapPin,
  Plus,
  ScanLine,
  User,
} from "lucide-react";
import { useDismissable } from "../hooks/useDismissable";
import {
  getClassBadgeClasses,
  getClassCardClasses,
  getDesktopClassMinHeight,
  isFortnightlyClass,
} from "../lib/classCardStyles";
import {
  addDays,
  getIsoWeekday,
  getWeekdayName,
  getWeekdayShortLabel,
  timeToMinutes,
  toDateKey,
} from "../lib/dateUtils";
import {
  computeShiftBlocks,
  computeWeekParity,
  computeWeeklySummary,
  getClassesForDay,
  getNightConflictClass,
} from "../lib/scheduleEngine";
import type {
  ClassSession,
  DayOfWeek,
  PracticeLocation,
  Semester,
  Subject,
  WeekParity,
} from "../types/domain";

interface ScheduleScreenProps {
  semesters: Semester[];
  selectedSemester: Semester | undefined;
  onSelectSemester: (semesterId: string) => void;
  weekParity: WeekParity;
  onSelectWeekParity: (parity: WeekParity) => void;
  selectedDay: DayOfWeek;
  onSelectDay: (day: DayOfWeek) => void;
  selectedClassId: string | null;
  classes: ClassSession[];
  subjects: Subject[];
  locations: PracticeLocation[];
  onOpenAddClass: () => void;
  onOpenClassDetail: (cls: ClassSession, dateKey: string) => void;
  onOpenFocusTimer: (label: string) => void;
  onCreateSemester?: () => void;
  onStartImport?: () => void;
}

const DAYS: DayOfWeek[] = [1, 2, 3, 4, 5];
const SHIFTS: Array<{
  id: "MANHÃ" | "TARDE" | "NOITE";
  defaultRange: string;
  freeLabel: string;
  minHeightClass: string;
}> = [
  { id: "MANHÃ", defaultRange: "08:00 – 12:00", freeLabel: "Revisão semanal", minHeightClass: "min-h-[116px]" },
  { id: "TARDE", defaultRange: "13:00 – 18:00", freeLabel: "Questões e revisão", minHeightClass: "min-h-[116px]" },
  { id: "NOITE", defaultRange: "18:30 – 20:30", freeLabel: "Estudo livre", minHeightClass: "min-h-[96px]" },
];

function getShiftForClass(cls: ClassSession): "MANHÃ" | "TARDE" | "NOITE" {
  const start = timeToMinutes(cls.startTime);
  if (start < timeToMinutes("12:00")) return "MANHÃ";
  if (start < timeToMinutes("18:00")) return "TARDE";
  return "NOITE";
}

export function ScheduleScreen({
  semesters,
  selectedSemester,
  onSelectSemester,
  weekParity,
  onSelectWeekParity,
  selectedDay,
  onSelectDay,
  selectedClassId,
  classes,
  subjects,
  locations,
  onOpenAddClass,
  onOpenClassDetail,
  onOpenFocusTimer,
  onCreateSemester,
  onStartImport,
}: ScheduleScreenProps) {
  const [semesterMenuOpen, setSemesterMenuOpen] = useState(false);
  const closeSemesterMenu = useCallback(() => setSemesterMenuOpen(false), []);
  const semesterMenuRef = useDismissable<HTMLDivElement>(semesterMenuOpen, closeSemesterMenu);

  const now = new Date();
  const todayKey = toDateKey(now);
  const currentIsoDay = getIsoWeekday(now);
  const hasSemester = Boolean(selectedSemester);
  const isArchived = selectedSemester?.isArchived ?? false;
  const baseParity = selectedSemester
    ? computeWeekParity(todayKey, selectedSemester.weekAStartDate)
    : weekParity;
  // On weekends the relevant week is the upcoming one (whose parity is inverted)
  const isWeekendToday = currentIsoDay > 5;
  const getDateKeyForDay = (day: DayOfWeek): string => {
    if (isWeekendToday) {
      const nextMondayOffset = 8 - currentIsoDay;
      const nextWeekParity = baseParity === "week_a" ? "week_b" : "week_a";
      const extraWeek = weekParity === nextWeekParity ? 0 : 7;
      return addDays(todayKey, nextMondayOffset + (day - 1) + extraWeek);
    }
    const extraWeek = weekParity !== baseParity ? 7 : 0;
    return addDays(todayKey, day - currentIsoDay + extraWeek);
  };
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const locationMap = new Map(locations.map((l) => [l.id, l]));

  const dayClasses = getClassesForDay(classes, selectedDay, weekParity);
  const shiftGroups = computeShiftBlocks(dayClasses);
  const summary = computeWeeklySummary(classes, weekParity);
  const hasAnyNightClass = DAYS.some((d) =>
    getClassesForDay(classes, d, weekParity).some((c) => getShiftForClass(c) === "NOITE"),
  );
  const visibleDesktopShifts = hasAnyNightClass
    ? SHIFTS
    : SHIFTS.filter((s) => s.id !== "NOITE");

  return (
    <div className="flex flex-col min-h-screen">
      {/* Header Mobile (< lg) */}
      <header className="lg:hidden px-page-margin pt-xl pb-md flex items-center justify-between gap-md relative">
        <div ref={semesterMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setSemesterMenuOpen((o) => !o)}
            aria-label="Selecionar período acadêmico"
            aria-expanded={semesterMenuOpen}
            className="inline-flex items-center gap-xs min-h-[40px] font-headline text-headline-lg text-on-surface rounded-md transition-opacity duration-120 ease-out hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span>{selectedSemester?.shortName ?? "Selecionar"}</span>
            <ChevronDown
              className="w-4 h-4 text-on-surface-secondary shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>

          {semesterMenuOpen ? (
            <div
              role="menu"
              className="absolute left-0 top-10 z-30 w-60 bg-surface-card border border-outline rounded-lg shadow-[0_8px_24px_rgba(15,23,42,0.12)] py-xs"
            >
              {semesters.map((sem) => (
                <button
                  key={sem.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onSelectSemester(sem.id);
                    setSemesterMenuOpen(false);
                  }}
                  className={`w-full text-left px-md py-sm flex items-center justify-between gap-sm font-body text-body-md hover:bg-surface-subtle ${
                    sem.id === selectedSemester?.id ? "text-primary font-medium" : "text-on-surface"
                  }`}
                >
                  <span className="truncate">{sem.name}</span>
                  {sem.isArchived ? (
                    <span className="font-label text-label-sm text-on-surface-muted">Arquivo</span>
                  ) : sem.isActive ? (
                    <span className="font-label text-label-sm text-on-practice-container">Ativo</span>
                  ) : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-sm">
          {hasSemester && !isArchived ? (
            <button
              type="button"
              onClick={onOpenAddClass}
              aria-label="Adicionar aula"
              className="inline-flex items-center justify-center w-10 h-10 bg-surface-card text-on-surface-secondary border border-outline rounded-md shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors duration-120 ease-out hover:bg-surface-subtle hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Plus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </header>

      {/* Header iPad / Desktop (lg:) */}
      <header className="hidden lg:flex px-xl pt-xl pb-lg items-center justify-between gap-md">
        <div className="flex flex-col gap-xs">
          <h1 className="font-headline text-headline-lg text-on-surface">Grade Semanal</h1>
          {selectedSemester ? (
            <p className="font-label text-label-md text-on-surface-secondary tabular-nums">
              Turma {selectedSemester.code} · {selectedSemester.subgroup}
            </p>
          ) : null}
        </div>

        <div className="flex items-center gap-md">
          <div
            role="tablist"
            aria-label="Alternar semana"
            className="inline-flex p-xs bg-surface-subtle border border-outline rounded-md gap-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={weekParity === "week_a"}
              onClick={() => onSelectWeekParity("week_a")}
              className={`px-md py-xs rounded-sm font-label text-body-medium transition-colors duration-120 ease-out ${
                weekParity === "week_a"
                  ? "bg-surface-card text-on-surface shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                  : "text-on-surface-secondary hover:text-on-surface"
              }`}
            >
              Semana A
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={weekParity === "week_b"}
              onClick={() => onSelectWeekParity("week_b")}
              className={`px-md py-xs rounded-sm font-label text-body-medium transition-colors duration-120 ease-out ${
                weekParity === "week_b"
                  ? "bg-surface-card text-on-surface shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                  : "text-on-surface-secondary hover:text-on-surface"
              }`}
            >
              Semana B
            </button>
          </div>

          {hasSemester && !isArchived ? (
            <button
              type="button"
              onClick={onOpenAddClass}
              className="inline-flex items-center gap-xs px-md py-sm bg-primary text-on-primary rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Plus className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Nova aula</span>
            </button>
          ) : null}
        </div>
      </header>

      <main className="flex-1 px-page-margin pb-[calc(6rem+env(safe-area-inset-bottom,0px))] lg:px-xl lg:pb-xl flex flex-col gap-lg">
        {!selectedSemester ? (
          <section
            aria-label="Nenhum período cadastrado"
            className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-page-margin lg:p-xl flex flex-col gap-md"
          >
            <div className="flex flex-col gap-xs">
              <h2 className="font-title text-title-md text-on-surface">
                Nenhum período cadastrado para exibir a grade
              </h2>
              <p className="font-body text-body-md text-on-surface-secondary max-w-[560px]">
                Crie um período acadêmico manualmente ou importe sua grade horária para começar a
                organizar suas aulas e checklists.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-sm">
              {onStartImport ? (
                <button
                  type="button"
                  onClick={onStartImport}
                  className="inline-flex items-center gap-xs px-md py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90"
                >
                  <ScanLine className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>Importar grade</span>
                </button>
              ) : null}
              {onCreateSemester ? (
                <button
                  type="button"
                  onClick={onCreateSemester}
                  className="inline-flex items-center gap-xs px-md py-sm min-h-[40px] bg-surface-card text-on-surface border border-outline rounded-md font-label text-body-medium hover:bg-surface-subtle"
                >
                  <Plus className="w-4 h-4 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
                  <span>Criar período</span>
                </button>
              ) : null}
            </div>
          </section>
        ) : (
          <>
        {isArchived ? (
          <div
            role="status"
            className="bg-surface-subtle border border-outline rounded-md px-md py-sm flex items-center gap-sm text-on-surface-secondary"
          >
            <Lock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="font-label text-label-md">
              Período arquivado · Visualização somente leitura
            </span>
          </div>
        ) : null}

        {/* Mobile: Filtros de Semana A/B e Dia Único (< lg) */}
        <section aria-label="Filtros da grade semanal" className="lg:hidden flex flex-col gap-md">
          <div
            role="tablist"
            aria-label="Alternar semana"
            className="grid grid-cols-2 p-xs bg-surface-subtle border border-outline rounded-md gap-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={weekParity === "week_a"}
              onClick={() => onSelectWeekParity("week_a")}
              className={`py-2 px-md min-h-[40px] rounded-sm font-label text-body-medium transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                weekParity === "week_a"
                  ? "bg-surface-card text-on-surface shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                  : "text-on-surface-secondary hover:text-on-surface"
              }`}
            >
              Semana A
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={weekParity === "week_b"}
              onClick={() => onSelectWeekParity("week_b")}
              className={`py-2 px-md min-h-[40px] rounded-sm font-label text-body-medium transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                weekParity === "week_b"
                  ? "bg-surface-card text-on-surface shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                  : "text-on-surface-secondary hover:text-on-surface"
              }`}
            >
              Semana B
            </button>
          </div>

          <div role="tablist" aria-label="Dias da semana" className="grid grid-cols-5 gap-sm">
            {DAYS.map((day) => {
              const selected = selectedDay === day;
              return (
                <button
                  key={day}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => onSelectDay(day)}
                  className={`py-sm min-h-[40px] rounded-full font-label text-label-sm uppercase tracking-wider transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                    selected
                      ? "bg-primary text-on-primary shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                      : "bg-surface-card border border-outline text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface"
                  }`}
                >
                  {getWeekdayShortLabel(day)}
                </button>
              );
            })}
          </div>
        </section>

        {/* Mobile: Visão do Dia Selecionado (< lg) */}
        <section aria-labelledby="selected-day-heading" className="lg:hidden flex flex-col gap-md">
          <div className="flex items-center justify-between">
            <h2 id="selected-day-heading" className="font-title text-title-md text-on-surface">
              {getWeekdayName(selectedDay)}
            </h2>
            {selectedSemester ? (
              <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                {selectedSemester.code} · {selectedSemester.subgroup}
              </span>
            ) : null}
          </div>

          {shiftGroups.map((group) => (
            <div key={group.shift} className="flex flex-col gap-sm">
              <span className="font-label text-label-sm text-on-surface-secondary uppercase tracking-wider">
                {group.shift}
              </span>

              {group.freeWindow ? (
                <article className="bg-study-window-container border border-dashed border-outline-dashed rounded-lg p-page-margin flex flex-col gap-md">
                  <div className="flex items-start justify-between gap-sm">
                    <div className="flex flex-col gap-xs">
                      <span className="font-label text-label-md text-on-surface-secondary tabular-nums">
                        {group.freeWindow.startTime} – {group.freeWindow.endTime}
                      </span>
                      <h3 className="font-title text-title-md text-on-surface">
                        Janela Livre de Estudo
                      </h3>
                    </div>
                    <span
                      role="status"
                      className="shrink-0 inline-flex items-center px-sm py-xs rounded-full bg-surface-card border border-outline text-on-surface-secondary font-label text-label-sm tabular-nums"
                    >
                      {group.freeWindow.durationLabel}
                    </span>
                  </div>

                  <p className="font-body text-body-md text-on-surface-secondary text-pretty">
                    {group.freeWindow.description}
                  </p>

                  <button
                    type="button"
                    onClick={() =>
                      onOpenFocusTimer(
                        `${getWeekdayName(selectedDay)} • ${group.freeWindow?.startTime} – ${group.freeWindow?.endTime}`,
                      )
                    }
                    className="w-full inline-flex items-center justify-center gap-xs px-page-margin py-sm bg-surface-card text-on-surface border border-outline rounded-md font-label text-body-medium transition-colors duration-120 ease-out hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <CalendarPlus
                      className="w-4 h-4 text-primary shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>Agendar bloco de estudo</span>
                  </button>
                </article>
              ) : (
                group.classes.map((cls) => {
                  const subject = subjectMap.get(cls.subjectId);
                  const location = cls.locationId ? locationMap.get(cls.locationId) : undefined;
                  const isPractice = cls.classType === "practice";
                  const isFortnightly = isFortnightlyClass(cls.frequency);
                  const prof = cls.professorOverride || subject?.professor || "A definir";
                  const freqLabel =
                    cls.frequency === "weekly"
                      ? isPractice
                        ? "Prática Semanal"
                        : "Teórica Semanal"
                      : isPractice
                        ? "Prática Quinzenal"
                        : "Teórica Quinzenal";
                  const weekSuffix =
                    cls.frequency === "week_a"
                      ? " (Semana A)"
                      : cls.frequency === "week_b"
                        ? " (Semana B)"
                        : "";

                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => onOpenClassDetail(cls, getDateKeyForDay(cls.dayOfWeek))}
                      className={`w-full text-left rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${getClassCardClasses(
                        { isPractice, isFortnightly },
                      )}`}
                    >
                      {!isFortnightly ? (
                        <div
                          className={`w-[3px] shrink-0 ${isPractice ? "bg-practice" : "bg-theory"}`}
                          aria-hidden="true"
                        />
                      ) : null}
                      <div className="p-page-margin flex-1 flex flex-col gap-sm min-w-0">
                        <div className="flex items-center justify-between gap-sm">
                          <span className="font-label text-label-md text-on-surface-secondary tabular-nums">
                            {cls.startTime} – {cls.endTime}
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
                            <MapPin
                              className="w-3.5 h-3.5 shrink-0"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            <span className="font-body text-body-md text-on-surface-secondary truncate">
                              {location?.name ?? cls.roomOrObs}
                            </span>
                          </div>
                          <div className="flex items-center gap-xs text-on-surface-secondary">
                            <User
                              className="w-3.5 h-3.5 shrink-0"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            <span className="font-body text-body-md text-on-surface-secondary truncate">
                              Prof. {prof}
                            </span>
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          ))}
        </section>

        {/* iPad / Desktop: Grade Semanal Completa de 5 Colunas (lg:) */}
        <section aria-label="Grade semanal completa" className="hidden lg:flex flex-col gap-md">
          {/* Cabeçalho dos Dias */}
          <div className="grid grid-cols-[56px_repeat(5,minmax(0,1fr))] gap-sm items-center">
            <div />
            {DAYS.map((day) => {
              const isToday = currentIsoDay === day;
              return (
                <div
                  key={day}
                  className={`text-center py-xs font-label text-label-sm uppercase tracking-wider ${
                    isToday
                      ? "rounded-full bg-primary-container text-primary"
                      : "text-on-surface-secondary"
                  }`}
                >
                  {getWeekdayShortLabel(day)}
                </div>
              );
            })}
          </div>

          {/* Linhas de Turnos: MANHÃ / TARDE (e NOITE quando houver aula noturna) */}
          {visibleDesktopShifts.map((shiftDef) => (
            <div
              key={shiftDef.id}
              className="grid grid-cols-[56px_repeat(5,minmax(0,1fr))] gap-sm items-stretch"
            >
              <div className="pt-sm font-label text-label-sm text-on-surface-secondary uppercase tracking-wider">
                {shiftDef.id}
              </div>

              {DAYS.map((day) => {
                const dayAllClasses = getClassesForDay(classes, day, weekParity);
                const dayList = dayAllClasses.filter(
                  (c) => getShiftForClass(c) === shiftDef.id,
                );

                if (dayList.length === 0) {
                  const nightConflict =
                    shiftDef.id === "NOITE" ? getNightConflictClass(dayAllClasses) : undefined;
                  if (nightConflict) {
                    return (
                      <div
                        key={`${shiftDef.id}-${day}`}
                        className={`bg-surface border border-outline rounded-lg p-sm flex flex-col justify-center ${shiftDef.minHeightClass}`}
                      >
                        <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                          Em aula até {nightConflict.endTime}
                        </span>
                      </div>
                    );
                  }

                  return (
                    <button
                      key={`${shiftDef.id}-${day}`}
                      type="button"
                      onClick={() =>
                        onOpenFocusTimer(
                          `${getWeekdayName(day)} (${shiftDef.id}) • ${shiftDef.defaultRange}`,
                        )
                      }
                      className={`text-left bg-study-window-container border border-dashed border-outline-dashed rounded-lg p-sm flex flex-col justify-between gap-xs transition-colors duration-120 ease-out hover:border-primary/50 hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${shiftDef.minHeightClass}`}
                    >
                      <div>
                        <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                          {shiftDef.defaultRange}
                        </span>
                        <p className="font-body text-body-medium text-on-surface mt-xs">
                          Janela Livre
                        </p>
                      </div>
                      <span className="font-label text-label-sm text-on-surface-secondary">
                        {shiftDef.freeLabel}
                      </span>
                    </button>
                  );
                }

                return (
                  <div key={`${shiftDef.id}-${day}`} className="flex flex-col gap-xs min-w-0">
                    {dayList.map((cls) => {
                      const subject = subjectMap.get(cls.subjectId);
                      const location = cls.locationId
                        ? locationMap.get(cls.locationId)
                        : undefined;
                      const isPractice = cls.classType === "practice";
                      const isFortnightly = isFortnightlyClass(cls.frequency);
                      const isSelected = selectedClassId === cls.id;
                      const durationMinutes = Math.max(
                        0,
                        timeToMinutes(cls.endTime) - timeToMinutes(cls.startTime),
                      );
                      const cardMinHeight = getDesktopClassMinHeight(durationMinutes);
                      const badgeHint =
                        cls.frequency === "week_a"
                          ? "Sem A"
                          : cls.frequency === "week_b"
                            ? "Sem B"
                            : cls.groupLabel !== "TODOS"
                              ? cls.groupLabel
                              : null;

                      return (
                        <button
                          key={cls.id}
                          type="button"
                          onClick={() => onOpenClassDetail(cls, getDateKeyForDay(cls.dayOfWeek))}
                          style={{ minHeight: `${cardMinHeight}px` }}
                          className={`w-full text-left rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden flex transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary shrink-0 ${getClassCardClasses(
                            { isPractice, isFortnightly, isSelected },
                          )}`}
                        >
                          {!isFortnightly ? (
                            <div
                              className={`w-[3px] shrink-0 ${isPractice ? "bg-practice" : "bg-theory"}`}
                              aria-hidden="true"
                            />
                          ) : null}
                          <div className="p-sm flex-1 flex flex-col justify-between gap-xs min-w-0">
                            <div>
                              <div className="flex items-center justify-between gap-xs">
                                <span
                                  className={`font-label text-label-sm tabular-nums ${
                                    isSelected ? "text-primary" : "text-on-surface-secondary"
                                  }`}
                                >
                                  {cls.startTime} – {cls.endTime}
                                </span>
                                {badgeHint ? (
                                  isFortnightly ? (
                                    <span
                                      className={`shrink-0 inline-flex items-center px-1.5 py-[1px] rounded-sm font-label text-label-sm ${getClassBadgeClasses(
                                        isPractice,
                                        true,
                                      )}`}
                                    >
                                      {badgeHint}
                                    </span>
                                  ) : (
                                    <span className="font-label text-label-sm text-on-surface-secondary truncate max-w-[68px]">
                                      {badgeHint}
                                    </span>
                                  )
                                ) : null}
                              </div>
                              <h3 className="font-title text-title-md text-on-surface mt-xs line-clamp-2 break-words">
                                {subject?.name ?? "Disciplina"}
                              </h3>
                            </div>
                            <span
                              className={`font-label text-label-sm truncate ${
                                isPractice ? "text-on-practice-container" : "text-theory"
                              }`}
                            >
                              {location?.name ?? cls.roomOrObs}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          ))}
        </section>

        {/* Resumo Semanal Discreto */}
        <section aria-label="Resumo semanal">
          <div className="bg-surface-card border border-outline rounded-lg px-page-margin py-md flex items-center justify-between gap-sm">
            <div className="flex items-center gap-sm text-on-surface-secondary">
              <Layers className="w-4 h-4 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <p className="font-label text-label-md text-on-surface-secondary tabular-nums">
                {summary.practicesCount} Práticas • {summary.theoriesCount} Teóricas •{" "}
                {summary.freeShiftsCount} Turnos Livres
              </p>
            </div>
          </div>
        </section>
          </>
        )}
      </main>
    </div>
  );
}
