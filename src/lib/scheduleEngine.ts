import {
  diffCalendarDays,
  formatDurationPt,
  getIsoWeekday,
  minutesToTime,
  parseDateKey,
  timeToMinutes,
  toDateKey,
} from "./dateUtils";
import type { ClassSession, DayOfWeek, WeekParity } from "../types/domain";

export interface TimelineBlock {
  kind: "class" | "free";
  id: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  classSession?: ClassSession;
  label?: string;
}

export interface ShiftGroup {
  shift: "MANHÃ" | "TARDE" | "NOITE";
  classes: ClassSession[];
  freeWindow: {
    startTime: string;
    endTime: string;
    durationLabel: string;
    description: string;
  } | null;
}

export interface NextPracticeResult {
  classSession: ClassSession;
  dayOfWeek: DayOfWeek;
  weekParity: WeekParity;
  isToday: boolean;
  daysAhead: number;
}

export interface WeeklySummary {
  practicesCount: number;
  theoriesCount: number;
  freeShiftsCount: number;
}

function normalizeToMondayKey(dateKey: string): string {
  const date = parseDateKey(dateKey);
  const isoDay = getIsoWeekday(date); // 1 (Mon) .. 7 (Sun)
  date.setDate(date.getDate() - (isoDay - 1));
  return toDateKey(date);
}

export function computeWeekParity(dateKey: string, weekAStartDate: string): WeekParity {
  const targetMonday = normalizeToMondayKey(dateKey);
  const baseMonday = normalizeToMondayKey(weekAStartDate);
  const days = diffCalendarDays(baseMonday, targetMonday);
  const weeksDiff = Math.floor(days / 7);
  const mod = ((weeksDiff % 2) + 2) % 2;
  return mod === 0 ? "week_a" : "week_b";
}

export function invertWeekParity(parity: WeekParity): WeekParity {
  return parity === "week_a" ? "week_b" : "week_a";
}

export function isClassActiveInWeek(cls: ClassSession, parity: WeekParity): boolean {
  return cls.frequency === "weekly" || cls.frequency === parity;
}

export function getClassesForDay(
  classes: ClassSession[],
  dayOfWeek: DayOfWeek,
  weekParity: WeekParity,
): ClassSession[] {
  return classes
    .filter((c) => c.dayOfWeek === dayOfWeek && isClassActiveInWeek(c, weekParity))
    .slice()
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
}

export function computeDayTimeline(dayClasses: ClassSession[]): TimelineBlock[] {
  if (dayClasses.length === 0) return [];
  const sorted = dayClasses
    .slice()
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  const blocks: TimelineBlock[] = [];
  const firstStart = timeToMinutes(sorted[0].startTime);

  // If the first class only starts in the afternoon (>= 12:30), surface morning study window
  if (firstStart >= timeToMinutes("12:30")) {
    const morningStart = timeToMinutes("08:00");
    const morningEnd = Math.min(firstStart, timeToMinutes("12:00"));
    const duration = morningEnd - morningStart;
    if (duration > 60) {
      blocks.push({
        kind: "free",
        id: "free-morning",
        startTime: "08:00",
        endTime: minutesToTime(morningEnd),
        durationMinutes: duration,
        label: `Manhã livre para estudos • ${formatDurationPt(duration)}`,
      });
    }
  }

  for (let i = 0; i < sorted.length; i += 1) {
    const current = sorted[i];
    const startMin = timeToMinutes(current.startTime);
    const endMin = timeToMinutes(current.endTime);

    blocks.push({
      kind: "class",
      id: current.id,
      startTime: current.startTime,
      endTime: current.endTime,
      durationMinutes: endMin - startMin,
      classSession: current,
    });

    const next = sorted[i + 1];
    if (next) {
      const nextStartMin = timeToMinutes(next.startTime);
      const gap = nextStartMin - endMin;
      if (gap > 60) {
        const overlapsLunch = endMin >= timeToMinutes("10:30") && endMin <= timeToMinutes("13:00");
        const prefix = overlapsLunch ? "Almoço e Revisão Rápida" : "Janela livre de estudo";
        blocks.push({
          kind: "free",
          id: `free-${current.id}-${next.id}`,
          startTime: current.endTime,
          endTime: next.startTime,
          durationMinutes: gap,
          label: `${prefix} • ${formatDurationPt(gap)}`,
        });
      }
    }
  }

  return blocks;
}

export function getNightConflictClass(dayClasses: ClassSession[]): ClassSession | undefined {
  const nightBoundary = timeToMinutes("18:00");
  return dayClasses.find(
    (c) =>
      timeToMinutes(c.startTime) < nightBoundary &&
      timeToMinutes(c.endTime) > nightBoundary,
  );
}

export function computeShiftBlocks(dayClasses: ClassSession[]): ShiftGroup[] {
  const sorted = dayClasses
    .slice()
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  const morning = sorted.filter((c) => timeToMinutes(c.startTime) < timeToMinutes("12:00"));
  const afternoon = sorted.filter((c) => {
    const start = timeToMinutes(c.startTime);
    return start >= timeToMinutes("12:00") && start < timeToMinutes("18:00");
  });
  const night = sorted.filter((c) => timeToMinutes(c.startTime) >= timeToMinutes("18:00"));

  const morningOverlapsAfternoon = morning.some(
    (c) => timeToMinutes(c.endTime) > timeToMinutes("13:00"),
  );

  const groups: ShiftGroup[] = [
    {
      shift: "MANHÃ",
      classes: morning,
      freeWindow:
        morning.length === 0
          ? {
              startTime: "08:00",
              endTime: "12:00",
              durationLabel: "4h livres",
              description: "Manhã livre para revisões e questões",
            }
          : null,
    },
    {
      shift: "TARDE",
      classes: afternoon,
      freeWindow:
        afternoon.length === 0 && !morningOverlapsAfternoon
          ? {
              startTime: "13:00",
              endTime: "18:00",
              durationLabel: "5h livres",
              description: "Tarde livre para revisões e questões",
            }
          : null,
    },
  ];

  if (night.length > 0) {
    groups.push({
      shift: "NOITE",
      classes: night,
      freeWindow: null,
    });
  }

  return groups;
}

export function findNextPractice(
  classes: ClassSession[],
  currentIsoWeekday: number, // 1..7
  currentMinutes: number,
  currentParity: WeekParity,
): NextPracticeResult | null {
  const practices = classes.filter((c) => c.classType === "practice");
  if (practices.length === 0) return null;

  for (let offset = 0; offset <= 14; offset += 1) {
    const rawDay = currentIsoWeekday + offset;
    const weekOffset = Math.floor((rawDay - 1) / 7);
    const weekdayZeroBased = (rawDay - 1) % 7; // 0..6
    const isoDay = weekdayZeroBased + 1; // 1..7

    if (isoDay > 5) continue;

    const targetDay = isoDay as DayOfWeek;
    const targetParity = weekOffset % 2 === 0 ? currentParity : invertWeekParity(currentParity);

    const dayPractices = getClassesForDay(practices, targetDay, targetParity).filter((c) => {
      if (offset === 0) {
        return timeToMinutes(c.endTime) > currentMinutes;
      }
      return true;
    });

    if (dayPractices.length > 0) {
      return {
        classSession: dayPractices[0],
        dayOfWeek: targetDay,
        weekParity: targetParity,
        isToday: offset === 0,
        daysAhead: offset,
      };
    }
  }

  return null;
}

export function computeWeeklySummary(
  classes: ClassSession[],
  weekParity: WeekParity,
): WeeklySummary {
  let practicesCount = 0;
  let theoriesCount = 0;
  let freeShiftsCount = 0;

  const days: DayOfWeek[] = [1, 2, 3, 4, 5];
  for (const day of days) {
    const dayClasses = getClassesForDay(classes, day, weekParity);
    for (const c of dayClasses) {
      if (c.classType === "practice") {
        practicesCount += 1;
      } else {
        theoriesCount += 1;
      }
    }

    const shifts = computeShiftBlocks(dayClasses);
    for (const group of shifts) {
      if (group.freeWindow !== null) {
        freeShiftsCount += 1;
      }
    }
  }

  return {
    practicesCount,
    theoriesCount,
    freeShiftsCount,
  };
}
