import { CalendarPlus, Check } from "lucide-react";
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

interface MobileFreeWindowCardProps {
  slot: DesktopFreeWindowSlot;
  dateKey: string;
  plannedBlocks: FreeWindowBlock[];
  isPast: boolean;
  onPlan: () => void;
}

/** Free window of the selected day (mobile): occupancy, planned blocks and the planner CTA. */
export function MobileFreeWindowCard({
  slot,
  dateKey,
  plannedBlocks,
  isPast,
  onPlan,
}: MobileFreeWindowCardProps) {
  const occupancy = computeWindowOccupancy(slot.startTime, slot.endTime, plannedBlocks);

  return (
    <article
      className={`min-w-0 overflow-hidden bg-study-window-container border border-dashed border-outline-dashed rounded-lg p-page-margin flex flex-col gap-md transition-opacity duration-120 ease-out ${
        isPast ? "opacity-60" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-sm">
        <div className="flex flex-col gap-xs">
          <span className="font-label text-label-md text-on-surface-secondary tabular-nums">
            {slot.startTime} – {slot.endTime}
          </span>
          <h3 className="font-title text-title-md text-on-surface">Janela Livre</h3>
        </div>
        <span
          role="status"
          className="shrink-0 inline-flex items-center px-sm py-xs rounded-full bg-surface-card border border-outline text-on-surface-secondary font-label text-label-sm tabular-nums"
        >
          {plannedBlocks.length > 0
            ? occupancy.freeMinutes > 0
              ? `${formatMinutesBrief(occupancy.freeMinutes)} livres`
              : "Turno planejado"
            : `${formatMinutesBrief(slot.durationMinutes)} livres`}
        </span>
      </div>

      {plannedBlocks.length > 0 ? <OccupancyBar summary={summarizeWindowOccupancy(occupancy)} /> : null}

      {plannedBlocks.length > 0 ? (
        <ul className="min-w-0 flex flex-col gap-xs">
          {plannedBlocks.map((b) => {
            const isDone = isBlockCompletedOnDate(b, dateKey);
            return (
              <li
                key={b.id}
                className="min-w-0 bg-surface-card border border-outline rounded-md px-sm py-xs flex items-center justify-between gap-sm"
              >
                <div className="flex items-center gap-xs min-w-0 flex-1">
                  <FreeBlockCategoryIcon category={b.category} className="w-3.5 h-3.5 text-primary shrink-0" />
                  <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                    <span
                      className={`font-body text-body-md truncate ${
                        isDone ? "line-through text-on-surface-secondary" : "text-on-surface"
                      }`}
                    >
                      {b.title}
                    </span>
                    <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                      {b.startTime} – {b.endTime}
                    </span>
                  </div>
                </div>
                {isDone ? (
                  <Check className="w-3.5 h-3.5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="font-body text-body-md text-on-surface-secondary text-pretty">
          Horário livre para estudo, revisões ou atividades pessoais.
        </p>
      )}

      <button
        type="button"
        onClick={onPlan}
        className="w-full inline-flex items-center justify-center gap-xs px-page-margin py-sm min-h-[40px] bg-surface-card text-on-surface border border-outline rounded-md font-label text-body-medium transition-colors duration-120 ease-out hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <CalendarPlus className="w-4 h-4 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>{plannedBlocks.length > 0 ? "Gerenciar blocos da janela" : "Planejar janela"}</span>
      </button>
    </article>
  );
}
