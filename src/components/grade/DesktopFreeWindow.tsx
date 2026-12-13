import type { CSSProperties, DragEventHandler } from "react";
import { FreeBlockCategoryIcon } from "../FreeWindowPlannerSheet";
import { OccupancyBar } from "../ClassCardParts";
import { summarizeWindowOccupancy } from "../../lib/classCardEngine";
import {
  computeWindowOccupancy,
  formatMinutesBrief,
  isBlockCompletedOnDate,
  type DesktopFreeWindowSlot,
} from "../../lib/freeWindowEngine";
import type { FreeWindowBlock } from "../../types/domain";

export type FreeWindowDropState = "idle" | "accepting" | "target";

interface DesktopFreeWindowProps {
  slot: DesktopFreeWindowSlot;
  dateKey: string;
  blocks: FreeWindowBlock[];
  topPx: number;
  heightPx: number;
  enterStyle: CSSProperties;
  isPast: boolean;
  dropState: FreeWindowDropState;
  onOpen: () => void;
  onDragOver?: DragEventHandler<HTMLButtonElement>;
  onDragLeave?: DragEventHandler<HTMLButtonElement>;
  onDrop?: DragEventHandler<HTMLButtonElement>;
}

/** Free window of the desktop weekly grid; opens the planner and accepts dropped reviews. */
export function DesktopFreeWindow({
  slot,
  dateKey,
  blocks,
  topPx,
  heightPx,
  enterStyle,
  isPast,
  dropState,
  onOpen,
  onDragOver,
  onDragLeave,
  onDrop,
}: DesktopFreeWindowProps) {
  const occ = computeWindowOccupancy(slot.startTime, slot.endTime, blocks);
  const maxVisibleBlocks = heightPx >= 180 ? 3 : heightPx >= 115 ? 2 : 1;
  const acceptsDrop = dropState !== "idle";

  return (
    <button
      type="button"
      onClick={onOpen}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      style={{ top: `${topPx}px`, height: `${heightPx}px`, ...enterStyle }}
      className={`grid-card-enter absolute left-1.5 right-1.5 text-left border rounded-md p-2 flex flex-col justify-between gap-1 overflow-hidden transition-[color,background-color,border-color,box-shadow,opacity,transform] duration-120 ease-out active:scale-[0.99] motion-reduce:active:scale-100 hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        dropState === "target"
          ? "z-10 bg-primary-container border-solid border-primary ring-2 ring-primary/30"
          : acceptsDrop
            ? "bg-primary-container/50 border-dashed border-primary/60"
            : "bg-study-window-container/60 border-dashed border-outline-dashed hover:border-primary/50 hover:bg-surface-subtle"
      } ${isPast ? "opacity-60" : ""} ${acceptsDrop ? "*:pointer-events-none" : ""}`}
    >
      {blocks.length === 0 ? (
        <>
          <div className="min-w-0">
            <span className="block font-label text-label-sm text-on-surface-secondary tabular-nums">
              {slot.startTime} – {slot.endTime}
            </span>
            <p className="font-body text-body-medium text-on-surface truncate mt-0.5">Janela Livre</p>
          </div>
          <OccupancyBar summary={summarizeWindowOccupancy(occ)} />
        </>
      ) : (
        <div className="flex flex-col gap-1 min-w-0 overflow-hidden">
          <div className="flex items-center justify-between gap-1">
            <span className="font-label text-[11px] leading-[14px] text-on-surface-secondary tabular-nums truncate">
              {slot.startTime} – {slot.endTime}
            </span>
            <span className="shrink-0 px-1.5 py-[1px] rounded bg-surface-card border border-outline font-label text-[10px] leading-[13px] text-primary tabular-nums">
              {occ.freeMinutes > 0 ? `${formatMinutesBrief(occ.freeMinutes)} livres` : "Planejado"}
            </span>
          </div>
          <div className="h-1 w-full shrink-0 rounded-full bg-outline/70 overflow-hidden" aria-hidden="true">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${summarizeWindowOccupancy(occ).percent}%` }}
            />
          </div>
          {blocks.slice(0, maxVisibleBlocks).map((b) => {
            const isDone = isBlockCompletedOnDate(b, dateKey);
            return (
              <div
                key={b.id}
                className="flex items-center gap-1 min-w-0 bg-surface-card/90 border border-outline/80 rounded px-1.5 py-0.5"
              >
                <FreeBlockCategoryIcon category={b.category} className="w-3 h-3 text-primary shrink-0" />
                <span className="font-label text-[11px] leading-[14px] text-on-surface-secondary tabular-nums shrink-0">
                  {b.startTime}
                </span>
                <span
                  className={`font-label text-[11px] leading-[14px] truncate ${
                    isDone ? "line-through text-on-surface-secondary" : "text-on-surface"
                  }`}
                >
                  {b.title}
                </span>
              </div>
            );
          })}
          {blocks.length > maxVisibleBlocks ? (
            <span className="font-label text-[10px] text-on-surface-secondary tabular-nums">
              +{blocks.length - maxVisibleBlocks} mais
            </span>
          ) : null}
        </div>
      )}
    </button>
  );
}
