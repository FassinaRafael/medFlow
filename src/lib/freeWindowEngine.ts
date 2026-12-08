import { formatDurationPt, minutesToTime, timeToMinutes } from "./dateUtils";
import { getClassesForDay, getNightConflictClass, type TimelineBlock } from "./scheduleEngine";
import type {
  ClassSession,
  DayOfWeek,
  FreeWindowBlock,
  FreeWindowContext,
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

export type MobileShiftItem =
  | { kind: "class"; startTime: string; classSession: ClassSession }
  | { kind: "free"; startTime: string; slot: DesktopFreeWindowSlot };

export interface MobileShiftSection {
  shift: "MANHÃ" | "TARDE" | "NOITE";
  items: MobileShiftItem[];
}

export function buildMobileShiftTimeline(daySchedule: DesktopDaySchedule): MobileShiftSection[] {
  const buckets: Record<"MANHÃ" | "TARDE" | "NOITE", MobileShiftItem[]> = {
    MANHÃ: [],
    TARDE: [],
    NOITE: [],
  };

  for (const cls of daySchedule.classes) {
    const startMin = timeToMinutes(cls.startTime);
    const shift: "MANHÃ" | "TARDE" | "NOITE" =
      startMin < timeToMinutes("12:00")
        ? "MANHÃ"
        : startMin < timeToMinutes("18:00")
          ? "TARDE"
          : "NOITE";
    buckets[shift].push({ kind: "class", startTime: cls.startTime, classSession: cls });
  }

  for (const slot of daySchedule.freeWindows) {
    buckets[slot.shiftLabel].push({ kind: "free", startTime: slot.startTime, slot });
  }

  const order: Array<"MANHÃ" | "TARDE" | "NOITE"> = ["MANHÃ", "TARDE", "NOITE"];
  const sections: MobileShiftSection[] = [];

  for (const shift of order) {
    const items = buckets[shift];
    if (items.length === 0) continue;
    items.sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
    sections.push({ shift, items });
  }

  return sections;
}

export function computeEnrichedDayTimeline(
  dayClasses: ClassSession[],
  hasAnyNightClass: boolean,
): TimelineBlock[] {
  const sorted = dayClasses
    .slice()
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  if (sorted.length === 0) {
    const emptyBlocks: TimelineBlock[] = [
      {
        kind: "free",
        id: "free-morning",
        startTime: "08:00",
        endTime: "12:00",
        durationMinutes: 240,
        label: `Manhã livre para estudos • ${formatDurationPt(240)}`,
      },
      {
        kind: "free",
        id: "free-afternoon",
        startTime: "13:00",
        endTime: "18:00",
        durationMinutes: 300,
        label: `Tarde livre para estudos • ${formatDurationPt(300)}`,
      },
    ];
    if (hasAnyNightClass) {
      emptyBlocks.push({
        kind: "free",
        id: "free-night",
        startTime: "18:30",
        endTime: "20:30",
        durationMinutes: 120,
        label: `Noite livre para estudos • ${formatDurationPt(120)}`,
      });
    }
    return emptyBlocks;
  }

  const blocks: TimelineBlock[] = [];
  const firstStart = timeToMinutes(sorted[0].startTime);
  const afternoonStartMin = timeToMinutes("13:00");
  const afternoonEndMin = timeToMinutes("18:00");

  if (firstStart >= timeToMinutes("12:00")) {
    blocks.push({
      kind: "free",
      id: "free-morning",
      startTime: "08:00",
      endTime: "12:00",
      durationMinutes: 240,
      label: `Manhã livre para estudos • ${formatDurationPt(240)}`,
    });

    const leadEnd = Math.min(firstStart, afternoonEndMin);
    if (leadEnd - afternoonStartMin >= 90) {
      const leadDuration = leadEnd - afternoonStartMin;
      blocks.push({
        kind: "free",
        id: "free-afternoon-lead",
        startTime: "13:00",
        endTime: minutesToTime(leadEnd),
        durationMinutes: leadDuration,
        label: `Tarde livre para estudos • ${formatDurationPt(leadDuration)}`,
      });
    }
  } else if (firstStart >= timeToMinutes("09:30")) {
    const leadDuration = firstStart - timeToMinutes("08:00");
    blocks.push({
      kind: "free",
      id: "free-morning-lead",
      startTime: "08:00",
      endTime: sorted[0].startTime,
      durationMinutes: leadDuration,
      label: `Manhã livre para estudos • ${formatDurationPt(leadDuration)}`,
    });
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
        const overlapsLunch =
          endMin >= timeToMinutes("10:30") && endMin <= timeToMinutes("13:00");
        const prefix = overlapsLunch
          ? "Almoço e Revisão Rápida"
          : "Janela livre de estudo";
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

  const daytimeClasses = sorted.filter((c) => timeToMinutes(c.startTime) < afternoonEndMin);
  const hasNightClassToday = sorted.some(
    (c) => timeToMinutes(c.startTime) >= afternoonEndMin,
  );
  const lastDaytimeEnd = daytimeClasses.reduce(
    (max, c) => Math.max(max, timeToMinutes(c.endTime)),
    0,
  );

  if (!hasNightClassToday && daytimeClasses.length > 0) {
    const trailStart = Math.max(afternoonStartMin, lastDaytimeEnd);
    const trailDuration = afternoonEndMin - trailStart;
    if (trailDuration >= 90) {
      blocks.push({
        kind: "free",
        id: "free-afternoon-trail",
        startTime: minutesToTime(trailStart),
        endTime: "18:00",
        durationMinutes: trailDuration,
        label: `Tarde livre para estudos • ${formatDurationPt(trailDuration)}`,
      });
    }
  }

  const nightConflict = getNightConflictClass(sorted);
  if (hasAnyNightClass && !hasNightClassToday && !nightConflict) {
    blocks.push({
      kind: "free",
      id: "free-night",
      startTime: "18:30",
      endTime: "20:30",
      durationMinutes: 120,
      label: `Noite livre para estudos • ${formatDurationPt(120)}`,
    });
  }

  return blocks.sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
}

function inferShiftFromTime(startTime: string): string {
  const mins = timeToMinutes(startTime);
  if (mins < timeToMinutes("12:00")) return "MANHÃ";
  if (mins < timeToMinutes("18:00")) return "TARDE";
  return "NOITE";
}

export function resolveWindowContextForBlock(params: {
  block: FreeWindowBlock;
  classes: ClassSession[];
  dateKey: string;
  weekParity: WeekParity;
  initialMode?: "plan" | "focus";
}): FreeWindowContext {
  const { block, classes, dateKey, weekParity, initialMode = "plan" } = params;
  const grid = computeDesktopTimeGrid(classes, weekParity);
  const dayWindows = grid.days[block.dayOfWeek]?.freeWindows ?? [];

  const blockStart = timeToMinutes(block.startTime);
  const blockEnd = timeToMinutes(block.endTime);

  const matchingWindow = dayWindows.find((w) => {
    const wStart = timeToMinutes(w.startTime);
    const wEnd = timeToMinutes(w.endTime);
    return blockStart < wEnd && blockEnd > wStart;
  });

  return {
    dayOfWeek: block.dayOfWeek,
    dateKey,
    weekParity,
    startTime: matchingWindow?.startTime ?? block.startTime,
    endTime: matchingWindow?.endTime ?? block.endTime,
    shiftLabel: matchingWindow?.shiftLabel ?? inferShiftFromTime(block.startTime),
    initialMode,
    initialBlockId: block.id,
  };
}
