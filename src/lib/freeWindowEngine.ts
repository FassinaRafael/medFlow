import { minutesToTime, timeToMinutes } from "./dateUtils";
import { getClassesForDay, getNightConflictClass } from "./scheduleEngine";
import type {
  ClassSession,
  DayOfWeek,
  FreeWindowBlock,
  WeekParity,
} from "../types/domain";

export interface WindowMatchQuery {
  semesterId: string;
  dayOfWeek: DayOfWeek;
  weekParity: WeekParity;
  dateKey: string;
}

export interface WindowOccupancyResult {
  totalMinutes: number;
  occupiedMinutes: number;
  freeMinutes: number;
  percentOccupied: number;
  nextAvailableRange: { startTime: string; endTime: string } | null;
}

export interface DesktopFreeWindowSlot {
  id: string;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  shiftLabel: "MANHÃ" | "TARDE" | "NOITE";
}

export interface DesktopDaySchedule {
  dayOfWeek: DayOfWeek;
  classes: ClassSession[];
  freeWindows: DesktopFreeWindowSlot[];
}

export interface DesktopTimeGridResult {
  gridStartHour: number;
  gridEndHour: number;
  hours: number[];
  hasAnyNightClass: boolean;
  days: Record<DayOfWeek, DesktopDaySchedule>;
}

const DAYS: DayOfWeek[] = [1, 2, 3, 4, 5];

export function formatMinutesBrief(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours > 0 && mins > 0) {
    return `${hours}h${String(mins).padStart(2, "0")}`;
  }
  if (hours > 0) {
    return `${hours}h`;
  }
  return `${mins}min`;
}

export function isBlockActiveForDate(
  block: FreeWindowBlock,
  query: WindowMatchQuery,
): boolean {
  if (block.semesterId !== query.semesterId) return false;
  if (block.dayOfWeek !== query.dayOfWeek) return false;
  if (block.recurrence === "weekly") return true;
  if (block.recurrence === "week_a") return query.weekParity === "week_a";
  if (block.recurrence === "week_b") return query.weekParity === "week_b";
  return block.dateKey === query.dateKey;
}

export function isBlockCompletedOnDate(
  block: FreeWindowBlock,
  dateKey: string,
): boolean {
  return (block.completedDates ?? []).includes(dateKey);
}

export function getBlocksForWindow(
  blocks: FreeWindowBlock[],
  query: WindowMatchQuery & { windowStart: string; windowEnd: string },
): FreeWindowBlock[] {
  const winStartMin = timeToMinutes(query.windowStart);
  const winEndMin = timeToMinutes(query.windowEnd);

  return blocks
    .filter((block) => {
      if (!isBlockActiveForDate(block, query)) return false;
      const bStart = timeToMinutes(block.startTime);
      const bEnd = timeToMinutes(block.endTime);
      return bEnd > winStartMin && bStart < winEndMin;
    })
    .slice()
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
}

export function hasBlockOverlap(
  candidateStart: string,
  candidateEnd: string,
  existingBlocks: FreeWindowBlock[],
  ignoreId?: string,
): boolean {
  const candStart = timeToMinutes(candidateStart);
  const candEnd = timeToMinutes(candidateEnd);
  if (candEnd <= candStart) return true;

  return existingBlocks.some((block) => {
    if (ignoreId && block.id === ignoreId) return false;
    const bStart = timeToMinutes(block.startTime);
    const bEnd = timeToMinutes(block.endTime);
    return candStart < bEnd && candEnd > bStart;
  });
}

export function computeWindowOccupancy(
  windowStart: string,
  windowEnd: string,
  blocks: FreeWindowBlock[],
): WindowOccupancyResult {
  const winStart = timeToMinutes(windowStart);
  const winEnd = timeToMinutes(windowEnd);
  const totalMinutes = Math.max(0, winEnd - winStart);

  if (totalMinutes === 0) {
    return {
      totalMinutes: 0,
      occupiedMinutes: 0,
      freeMinutes: 0,
      percentOccupied: 0,
      nextAvailableRange: null,
    };
  }

  const intervals = blocks
    .map((b) => ({
      start: Math.max(winStart, timeToMinutes(b.startTime)),
      end: Math.min(winEnd, timeToMinutes(b.endTime)),
    }))
    .filter((iv) => iv.end > iv.start)
    .sort((a, b) => a.start - b.start);

  const merged: Array<{ start: number; end: number }> = [];
  for (const iv of intervals) {
    const last = merged[merged.length - 1];
    if (last && iv.start <= last.end) {
      last.end = Math.max(last.end, iv.end);
    } else {
      merged.push({ ...iv });
    }
  }

  const occupiedMinutes = merged.reduce((acc, iv) => acc + (iv.end - iv.start), 0);
  const freeMinutes = Math.max(0, totalMinutes - occupiedMinutes);
  const percentOccupied = Math.min(100, Math.round((occupiedMinutes / totalMinutes) * 100));

  let nextAvailableRange: { startTime: string; endTime: string } | null = null;
  let cursor = winStart;
  const gaps: Array<{ start: number; end: number }> = [];

  for (const iv of merged) {
    if (iv.start - cursor >= 15) {
      gaps.push({ start: cursor, end: iv.start });
    }
    cursor = Math.max(cursor, iv.end);
  }
  if (winEnd - cursor >= 15) {
    gaps.push({ start: cursor, end: winEnd });
  }

  if (gaps.length > 0) {
    const firstGap = gaps[0];
    const gapLen = firstGap.end - firstGap.start;
    const suggestedEnd = gapLen > 120 ? firstGap.start + 90 : firstGap.end;
    nextAvailableRange = {
      startTime: minutesToTime(firstGap.start),
      endTime: minutesToTime(suggestedEnd),
    };
  }

  return {
    totalMinutes,
    occupiedMinutes,
    freeMinutes,
    percentOccupied,
    nextAvailableRange,
  };
}

export function computeDesktopTimeGrid(
  classes: ClassSession[],
  weekParity: WeekParity,
): DesktopTimeGridResult {
  const dayClassesMap = new Map<DayOfWeek, ClassSession[]>();
  const allActiveClasses: ClassSession[] = [];

  for (const day of DAYS) {
    const list = getClassesForDay(classes, day, weekParity);
    dayClassesMap.set(day, list);
    allActiveClasses.push(...list);
  }

  let minStartMin = timeToMinutes("07:00");
  let maxEndMin = timeToMinutes("20:00");
  let hasAnyNightClass = false;

  for (const cls of allActiveClasses) {
    const s = timeToMinutes(cls.startTime);
    const e = timeToMinutes(cls.endTime);
    if (s < minStartMin) minStartMin = s;
    if (e > maxEndMin) maxEndMin = e;
    if (s >= timeToMinutes("18:00")) {
      hasAnyNightClass = true;
    }
  }

  const gridStartHour = Math.min(7, Math.floor(minStartMin / 60));
  const gridEndHour = Math.max(20, Math.ceil(maxEndMin / 60));
  const hours: number[] = [];
  for (let h = gridStartHour; h <= gridEndHour; h += 1) {
    hours.push(h);
  }

  const morningStartMin = timeToMinutes("08:00");
  const morningEndMin = timeToMinutes("12:00");
  const afternoonStartMin = timeToMinutes("13:00");
  const afternoonEndMin = timeToMinutes("18:00");
  const nightStartMin = timeToMinutes("18:30");
  const nightEndMin = Math.min(timeToMinutes("20:30"), gridEndHour * 60);

  const days = {} as Record<DayOfWeek, DesktopDaySchedule>;

  for (const day of DAYS) {
    const dayList = dayClassesMap.get(day) ?? [];
    const freeWindows: DesktopFreeWindowSlot[] = [];

    const morningClasses = dayList.filter(
      (c) => timeToMinutes(c.startTime) < morningEndMin,
    );
    if (morningClasses.length === 0) {
      freeWindows.push({
        id: `grid-free-${day}-morning`,
        dayOfWeek: day,
        startTime: "08:00",
        endTime: "12:00",
        durationMinutes: morningEndMin - morningStartMin,
        shiftLabel: "MANHÃ",
      });
    } else {
      const firstMorningStart = timeToMinutes(morningClasses[0].startTime);
      if (firstMorningStart - morningStartMin >= 90) {
        freeWindows.push({
          id: `grid-free-${day}-morning-lead`,
          dayOfWeek: day,
          startTime: "08:00",
          endTime: morningClasses[0].startTime,
          durationMinutes: firstMorningStart - morningStartMin,
          shiftLabel: "MANHÃ",
        });
      }
    }

    const latestMorningEnd = morningClasses.reduce(
      (max, c) => Math.max(max, timeToMinutes(c.endTime)),
      0,
    );
    const afternoonClasses = dayList.filter((c) => {
      const s = timeToMinutes(c.startTime);
      return s >= morningEndMin && s < afternoonEndMin;
    });

    let cursor = Math.max(afternoonStartMin, latestMorningEnd);
    let afternoonIdx = 0;
    for (const cls of afternoonClasses) {
      const s = timeToMinutes(cls.startTime);
      const e = timeToMinutes(cls.endTime);
      if (s - cursor >= 90) {
        freeWindows.push({
          id: `grid-free-${day}-afternoon-${afternoonIdx}`,
          dayOfWeek: day,
          startTime: minutesToTime(cursor),
          endTime: minutesToTime(s),
          durationMinutes: s - cursor,
          shiftLabel: "TARDE",
        });
        afternoonIdx += 1;
      }
      cursor = Math.max(cursor, e);
    }

    if (afternoonEndMin - cursor >= 90) {
      freeWindows.push({
        id: `grid-free-${day}-afternoon-${afternoonIdx}`,
        dayOfWeek: day,
        startTime: minutesToTime(cursor),
        endTime: minutesToTime(afternoonEndMin),
        durationMinutes: afternoonEndMin - cursor,
        shiftLabel: "TARDE",
      });
    }

    if (hasAnyNightClass) {
      const nightClasses = dayList.filter(
        (c) => timeToMinutes(c.startTime) >= afternoonEndMin,
      );
      const conflict = getNightConflictClass(dayList);
      if (nightClasses.length === 0 && !conflict && nightEndMin - nightStartMin >= 60) {
        freeWindows.push({
          id: `grid-free-${day}-night`,
          dayOfWeek: day,
          startTime: minutesToTime(nightStartMin),
          endTime: minutesToTime(nightEndMin),
          durationMinutes: nightEndMin - nightStartMin,
          shiftLabel: "NOITE",
        });
      }
    }

    days[day] = {
      dayOfWeek: day,
      classes: dayList,
      freeWindows,
    };
  }

  return {
    gridStartHour,
    gridEndHour,
    hours,
    hasAnyNightClass,
    days,
  };
}
