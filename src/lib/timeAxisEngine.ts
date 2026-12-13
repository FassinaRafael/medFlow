import { timeToMinutes } from "./dateUtils";

export interface TimeRange {
  startTime: string;
  endTime: string;
}

export interface TimeAxisRow {
  hour: number;
  top: number;
  height: number;
  /** Hour with nothing scheduled, drawn as a thin band when compacting. */
  collapsed: boolean;
}

export interface TimeAxis {
  rows: TimeAxisRow[];
  totalHeight: number;
  /** Vertical position (px) of a time of day given in minutes. */
  toPx: (minutes: number) => number;
}

/**
 * Builds the vertical scale of the weekly grid. With `compact`, every hour in
 * `[startHour, endHour)` that no range touches shrinks to `collapsedHeight`, so
 * empty mornings or long lunch breaks stop eating screen space.
 */
export function buildTimeAxis(params: {
  startHour: number;
  endHour: number;
  pxPerHour: number;
  collapsedHeight: number;
  occupied: readonly TimeRange[];
  compact: boolean;
}): TimeAxis {
  const { startHour, endHour, pxPerHour, collapsedHeight, occupied, compact } = params;
  const ranges = occupied
    .map((r) => ({ start: timeToMinutes(r.startTime), end: timeToMinutes(r.endTime) }))
    .filter((r) => r.end > r.start);

  const rows: TimeAxisRow[] = [];
  let top = 0;
  for (let hour = startHour; hour < endHour; hour += 1) {
    const hourStart = hour * 60;
    const hourEnd = hourStart + 60;
    const isUsed = ranges.some((r) => r.start < hourEnd && r.end > hourStart);
    const collapsed = compact && !isUsed;
    const height = collapsed ? collapsedHeight : pxPerHour;
    rows.push({ hour, top, height, collapsed });
    top += height;
  }

  const toPx = (minutes: number): number => {
    if (rows.length === 0) return 0;
    const first = rows[0];
    if (minutes <= first.hour * 60) return 0;
    for (const row of rows) {
      const rowStart = row.hour * 60;
      if (minutes < rowStart + 60) {
        return row.top + ((minutes - rowStart) / 60) * row.height;
      }
    }
    return top;
  };

  return { rows, totalHeight: top, toPx };
}

export interface WeekLoadInput {
  classes: readonly TimeRange[];
  windows: ReadonlyArray<TimeRange & { plannedMinutes: number }>;
  examsCount: number;
}

export interface WeekLoadSummary {
  classMinutes: number;
  freeMinutes: number;
  plannedMinutes: number;
  /** 0–100 share of free time already planned. */
  plannedPercent: number;
  examsCount: number;
}

/** Totals for the footer of the weekly grid. */
export function computeWeekLoad(input: WeekLoadInput): WeekLoadSummary {
  const duration = (r: TimeRange) => Math.max(0, timeToMinutes(r.endTime) - timeToMinutes(r.startTime));
  const classMinutes = input.classes.reduce((sum, r) => sum + duration(r), 0);
  const freeMinutes = input.windows.reduce((sum, w) => sum + duration(w), 0);
  const plannedMinutes = input.windows.reduce(
    (sum, w) => sum + Math.min(duration(w), Math.max(0, w.plannedMinutes)),
    0,
  );
  return {
    classMinutes,
    freeMinutes,
    plannedMinutes,
    plannedPercent: freeMinutes > 0 ? Math.round((plannedMinutes / freeMinutes) * 100) : 0,
    examsCount: input.examsCount,
  };
}
