import type { CSSProperties, DragEventHandler } from "react";
import { Check } from "lucide-react";
import { FreeBlockCategoryIcon } from "../FreeWindowPlannerSheet";
import { OccupancyBar } from "../ClassCardParts";
import { summarizeWindowOccupancy } from "../../lib/classCardEngine";
import {
  computeWindowOccupancy,
  formatMinutesBrief,
  isBlockCompletedOnDate,
  type DesktopFreeWindowSlot,
} from "../../lib/freeWindowEngine";
import {
  layoutWindowBlocks,
  type WindowBlockPlacement,
} from "../../lib/windowBlockLayoutEngine";
import type { FreeWindowBlock } from "../../types/domain";

/** The window sits 2px below its start on the axis, plus its 1px border. */
const WINDOW_ORIGIN_OFFSET_PX = 3;
/** Free stretches shorter than this get no "Xh livres" label. */
const GAP_LABEL_MIN_HEIGHT = 20;

export type FreeWindowDropState = "idle" | "accepting" | "target";

interface DesktopFreeWindowProps {
  slot: DesktopFreeWindowSlot;
  dateKey: string;
  blocks: FreeWindowBlock[];
  topPx: number;
  heightPx: number;
  /** Time axis of the grid, so blocks line up with the hour lines. */
  axisToPx: (minutes: number) => number;
  enterStyle: CSSProperties;
  isPast: boolean;
  dropState: FreeWindowDropState;
  onOpen: () => void;
  onDragOver?: DragEventHandler<HTMLButtonElement>;
  onDragLeave?: DragEventHandler<HTMLButtonElement>;
  onDrop?: DragEventHandler<HTMLButtonElement>;
}

interface WindowBlockChipProps {
  block: FreeWindowBlock;
  placement: WindowBlockPlacement;
  isDone: boolean;
}

/** Planned block drawn at its real time inside the window; content shrinks with its height. */
function WindowBlockChip({ block, placement, isDone }: WindowBlockChipProps) {
  const { top, height, lane, laneCount, size } = placement;
  const isNarrow = laneCount > 1;
  const titleClass = isDone ? "line-through text-on-surface-secondary" : "text-on-surface";
  return (
    <div
      className={`absolute overflow-hidden rounded-[5px] border flex shadow-[0_1px_1px_rgba(15,23,42,0.04)] ${
        isDone ? "bg-surface-card/70 border-outline/60" : "bg-surface-card border-outline/90"
      }`}
      style={{
        top: `${top}px`,
        height: `${height}px`,
        left: `calc(${(lane * 100) / laneCount}% + 3px)`,
        width: `calc(${100 / laneCount}% - ${laneCount > 1 ? 4 : 6}px)`,
      }}
    >
      <span className={`w-[2px] shrink-0 ${isDone ? "bg-primary/40" : "bg-primary"}`} aria-hidden="true" />
      {size === "full" && isNarrow ? (
        <span className="flex-1 min-w-0 px-1 py-1 flex flex-col gap-[1px]">
          <span
            className={`min-w-0 font-label text-[11px] leading-[14px] break-words hyphens-auto ${
              height >= 58 ? "line-clamp-3" : "line-clamp-2"
            } ${titleClass}`}
          >
            {block.title}
          </span>
          {height >= 58 ? (
            <span className="font-label text-[10px] leading-[13px] text-on-surface-secondary tabular-nums truncate">
              {block.startTime}
            </span>
          ) : null}
        </span>
      ) : size === "full" ? (
        <span className="flex-1 min-w-0 px-1.5 py-1 flex flex-col gap-[1px]">
          <span className="flex items-start gap-1 min-w-0">
            <FreeBlockCategoryIcon category={block.category} className="w-3 h-3 mt-[1px] text-primary shrink-0" />
            <span
              className={`min-w-0 flex-1 font-label text-[11px] leading-[14px] break-words ${
                height >= 58 ? "line-clamp-2" : "truncate"
              } ${titleClass}`}
            >
              {block.title}
            </span>
            {isDone ? (
              <Check className="w-3 h-3 mt-[1px] text-primary shrink-0" strokeWidth={1.75} aria-label="Concluído" />
            ) : null}
          </span>
          <span className="pl-4 font-label text-[10px] leading-[13px] text-on-surface-secondary tabular-nums truncate">
            {block.startTime} – {block.endTime}
          </span>
        </span>
      ) : size === "row" ? (
        <span className="flex-1 min-w-0 px-1.5 flex items-center gap-1">
          <FreeBlockCategoryIcon category={block.category} className="w-3 h-3 text-primary shrink-0" />
          {!isNarrow ? (
            <span className="font-label text-[10px] leading-[13px] text-on-surface-secondary tabular-nums shrink-0">
              {block.startTime}
            </span>
          ) : null}
          <span className={`min-w-0 flex-1 font-label text-[11px] leading-[14px] truncate ${titleClass}`}>
            {block.title}
          </span>
          {isDone ? (
            <Check className="w-3 h-3 text-primary shrink-0" strokeWidth={1.75} aria-label="Concluído" />
          ) : null}
        </span>
      ) : (
        <span
          className={`flex-1 min-w-0 px-1 flex items-center font-label text-[10px] leading-[12px] truncate ${titleClass}`}
        >
          <span className="sr-only">{block.startTime} </span>
          {block.title}
        </span>
      )}
    </div>
  );
}

/** Free window of the desktop weekly grid; opens the planner and accepts dropped reviews. */
export function DesktopFreeWindow({
  slot,
  dateKey,
  blocks,
  topPx,
  heightPx,
  axisToPx,
  enterStyle,
  isPast,
  dropState,
  onOpen,
  onDragOver,
  onDragLeave,
  onDrop,
}: DesktopFreeWindowProps) {
  const occ = computeWindowOccupancy(slot.startTime, slot.endTime, blocks);
  const occupancySummary = summarizeWindowOccupancy(occ);
  const acceptsDrop = dropState !== "idle";
  const hasBlocks = blocks.length > 0;
  const blockById = new Map(blocks.map((b) => [b.id, b]));
  const layout = layoutWindowBlocks({
    windowStart: slot.startTime,
    windowEnd: slot.endTime,
    blocks,
    toPx: axisToPx,
    originOffsetPx: WINDOW_ORIGIN_OFFSET_PX,
    innerHeightPx: heightPx - 2,
    minBlockHeightPx: 14,
    insetPx: 1,
  });

  return (
    <button
      type="button"
      onClick={onOpen}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      title={`${slot.startTime} – ${slot.endTime} · ${occupancySummary.label}`}
      style={{ top: `${topPx}px`, height: `${heightPx}px`, ...enterStyle }}
      className={`grid-card-enter absolute left-1.5 right-1.5 text-left border rounded-md ${hasBlocks ? "p-0" : "p-2"} flex flex-col justify-between gap-1 overflow-hidden transition-[color,background-color,border-color,box-shadow,opacity,transform] duration-120 ease-out active:scale-[0.99] motion-reduce:active:scale-100 hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        dropState === "target"
          ? "z-10 bg-primary-container border-solid border-primary ring-2 ring-primary/30"
          : acceptsDrop
            ? "bg-primary-container/50 border-dashed border-primary/60"
            : "bg-study-window-container/60 border-dashed border-outline-dashed hover:border-primary/50 hover:bg-surface-subtle"
      } ${isPast ? "opacity-60" : ""} ${acceptsDrop ? "*:pointer-events-none" : ""}`}
    >
      {!hasBlocks ? (
        <>
          <div className="min-w-0">
            <span className="block font-label text-label-sm text-on-surface-secondary tabular-nums">
              {slot.startTime} – {slot.endTime}
            </span>
            <p className="font-body text-body-medium text-on-surface truncate mt-0.5">Janela Livre</p>
          </div>
          <OccupancyBar summary={occupancySummary} />
        </>
      ) : (
        <>
          <span className="sr-only">
            Janela livre {slot.startTime} – {slot.endTime}, {occupancySummary.label}.
          </span>
          {layout.gaps.map((gap) =>
            gap.height >= GAP_LABEL_MIN_HEIGHT ? (
              <span
                key={`gap-${gap.top}`}
                aria-hidden="true"
                className="absolute left-2 right-2 truncate font-label text-[10px] leading-[13px] text-on-surface-secondary tabular-nums"
                style={{ top: `${gap.top + Math.min(6, (gap.height - 13) / 2)}px` }}
              >
                {formatMinutesBrief(gap.minutes)} livres
              </span>
            ) : null,
          )}
          {layout.blocks.map((placement) => {
            const block = blockById.get(placement.id);
            if (!block) return null;
            return (
              <WindowBlockChip
                key={placement.id}
                block={block}
                placement={placement}
                isDone={isBlockCompletedOnDate(block, dateKey)}
              />
            );
          })}
        </>
      )}
    </button>
  );
}
