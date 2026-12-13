import { timeToMinutes } from "./dateUtils";

export interface WindowBlockTimeRange {
  id: string;
  startTime: string;
  endTime: string;
}

/** How much content a block can show at its rendered height. */
export type WindowBlockSize = "full" | "row" | "tiny";

export interface WindowBlockPlacement {
  id: string;
  /** Px from the top of the window's content box. */
  top: number;
  height: number;
  /** Column inside a group of overlapping blocks, and how many columns the group has. */
  lane: number;
  laneCount: number;
  /** Clipped to the window. */
  startMinutes: number;
  endMinutes: number;
  size: WindowBlockSize;
}

export interface WindowGapPlacement {
  top: number;
  height: number;
  minutes: number;
}

export interface WindowBlockLayout {
  blocks: WindowBlockPlacement[];
  /** Free stretches of the window, top to bottom. */
  gaps: WindowGapPlacement[];
}

export const FULL_BLOCK_MIN_HEIGHT = 40;
export const ROW_BLOCK_MIN_HEIGHT = 22;

function sizeForHeight(height: number): WindowBlockSize {
  if (height >= FULL_BLOCK_MIN_HEIGHT) return "full";
  if (height >= ROW_BLOCK_MIN_HEIGHT) return "row";
  return "tiny";
}

/**
 * Lays out the planned blocks of a free window like a small calendar: each block
 * sits at its real time on the grid's (possibly compacted) time axis, overlapping
 * blocks share the width in lanes, and the free stretches between them are returned
 * so the UI can label them.
 *
 * `originOffsetPx` is the distance between the axis position of the window start
 * and the top of the window's content box (inset + border).
 */
export function layoutWindowBlocks(params: {
  windowStart: string;
  windowEnd: string;
  blocks: readonly WindowBlockTimeRange[];
  toPx: (minutes: number) => number;
  originOffsetPx: number;
  innerHeightPx: number;
  minBlockHeightPx: number;
  /** Space kept above and below each block so neighbours don't touch. */
  insetPx: number;
}): WindowBlockLayout {
  const { blocks, toPx, originOffsetPx, innerHeightPx, minBlockHeightPx, insetPx } = params;
  const winStart = timeToMinutes(params.windowStart);
  const winEnd = timeToMinutes(params.windowEnd);
  const origin = toPx(winStart) + originOffsetPx;
  const yOf = (minutes: number) => toPx(minutes) - origin;

  const clipped = blocks
    .map((b) => ({
      id: b.id,
      start: Math.max(winStart, timeToMinutes(b.startTime)),
      end: Math.min(winEnd, timeToMinutes(b.endTime)),
    }))
    .filter((b) => b.end > b.start)
    .sort((a, b) => a.start - b.start || b.end - a.end);

  // Lanes: greedy per cluster of transitively overlapping blocks.
  const laneOf = new Map<string, number>();
  const laneCountOf = new Map<string, number>();
  let cluster: string[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -Infinity;
  const closeCluster = () => {
    for (const id of cluster) laneCountOf.set(id, laneEnds.length);
    cluster = [];
    laneEnds = [];
  };
  for (const b of clipped) {
    if (b.start >= clusterEnd) closeCluster();
    let lane = laneEnds.findIndex((end) => end <= b.start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(b.end);
    } else {
      laneEnds[lane] = b.end;
    }
    laneOf.set(b.id, lane);
    cluster.push(b.id);
    clusterEnd = Math.max(clusterEnd, b.end);
  }
  closeCluster();

  const placed: WindowBlockPlacement[] = clipped.map((b) => {
    const rawTop = yOf(b.start);
    const rawHeight = yOf(b.end) - rawTop;
    const height = Math.min(innerHeightPx, Math.max(minBlockHeightPx, rawHeight - insetPx * 2));
    const top = Math.max(0, Math.min(rawTop + insetPx, innerHeightPx - height));
    return {
      id: b.id,
      top,
      height,
      lane: laneOf.get(b.id) ?? 0,
      laneCount: laneCountOf.get(b.id) ?? 1,
      startMinutes: b.start,
      endMinutes: b.end,
      size: sizeForHeight(height),
    };
  });

  const gaps: WindowGapPlacement[] = [];
  const pushGap = (start: number, end: number) => {
    if (end <= start) return;
    const top = Math.max(0, yOf(start));
    const bottom = Math.min(innerHeightPx, yOf(end));
    gaps.push({ top, height: Math.max(0, bottom - top), minutes: end - start });
  };
  let cursor = winStart;
  for (const b of clipped) {
    if (b.start > cursor) pushGap(cursor, b.start);
    cursor = Math.max(cursor, b.end);
  }
  pushGap(cursor, winEnd);

  return { blocks: placed, gaps };
}
