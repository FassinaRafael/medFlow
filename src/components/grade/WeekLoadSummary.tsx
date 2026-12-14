import { CalendarClock, CalendarPlus, Layers, Share2 } from "lucide-react";
import { m } from "motion/react";
import { formatMinutesBrief } from "../../lib/freeWindowEngine";
import { NUMBER_TWEEN } from "../../lib/motion";
import type { WeekLoadSummary as WeekLoad } from "../../lib/timeAxisEngine";
import { AnimatedNumber } from "../AnimatedNumber";

interface WeekLoadSummaryProps {
  load: WeekLoad;
  practicesCount: number;
  theoriesCount: number;
  onShare?: () => void;
}

/** Footer of the weekly grade: class load, planned free time and exams of the viewed week. */
export function WeekLoadSummary({ load, practicesCount, theoriesCount, onShare }: WeekLoadSummaryProps) {
  return (
    <section aria-label="Resumo semanal">
      <div className="bg-surface-card border border-outline rounded-lg px-page-margin py-md flex flex-wrap items-center justify-between gap-md">
        <dl className="flex flex-wrap items-center gap-x-lg gap-y-sm min-w-0">
          <div className="flex items-center gap-xs min-w-0">
            <Layers className="w-4 h-4 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <dt className="sr-only">Aulas</dt>
            <dd className="font-label text-label-md text-on-surface tabular-nums">
              <AnimatedNumber value={load.classMinutes} format={formatMinutesBrief} /> de aula
              <span className="text-on-surface-secondary">
                {" "}
                · {practicesCount} {practicesCount === 1 ? "prática" : "práticas"} · {theoriesCount}{" "}
                {theoriesCount === 1 ? "teórica" : "teóricas"}
              </span>
            </dd>
          </div>
          <div className="flex items-center gap-sm min-w-0">
            <CalendarPlus className="w-4 h-4 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <dt className="sr-only">Tempo livre planejado</dt>
            <dd className="flex items-center gap-sm font-label text-label-md text-on-surface tabular-nums">
              {load.plannedMinutes > 0 ? (
                <span>
                  <AnimatedNumber value={load.plannedMinutes} format={formatMinutesBrief} />
                  <span className="text-on-surface-secondary">
                    {" "}
                    de <AnimatedNumber value={load.freeMinutes} format={formatMinutesBrief} /> livres
                    planejadas
                  </span>
                </span>
              ) : (
                <span>
                  <AnimatedNumber value={load.freeMinutes} format={formatMinutesBrief} /> livres
                  <span className="text-on-surface-secondary"> · nada planejado ainda</span>
                </span>
              )}
              <span
                role="meter"
                aria-label={`${load.plannedPercent}% do tempo livre planejado`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={load.plannedPercent}
                className="hidden sm:block w-16 h-1 rounded-full bg-outline/70 overflow-hidden"
              >
                <m.span
                  className="block h-full w-full rounded-full bg-primary origin-left"
                  initial={false}
                  animate={{ scaleX: load.plannedPercent / 100 }}
                  transition={NUMBER_TWEEN}
                />
              </span>
            </dd>
          </div>
          <div className="flex items-center gap-xs min-w-0">
            <CalendarClock
              className={`w-4 h-4 shrink-0 ${load.examsCount > 0 ? "text-warning" : "text-on-surface-muted"}`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <dt className="sr-only">Provas</dt>
            <dd
              className={`font-label text-label-md tabular-nums ${
                load.examsCount > 0 ? "text-warning" : "text-on-surface-secondary"
              }`}
            >
              {load.examsCount === 0
                ? "Sem provas"
                : load.examsCount === 1
                  ? "1 prova"
                  : `${load.examsCount} provas`}
            </dd>
          </div>
        </dl>
        {onShare ? (
          <button
            type="button"
            onClick={onShare}
            className="shrink-0 inline-flex items-center gap-xs px-sm py-xs min-h-[36px] rounded-md bg-surface-subtle border border-outline font-label text-label-sm text-primary hover:bg-primary-container transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Share2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Compartilhar grade</span>
          </button>
        ) : null}
      </div>
    </section>
  );
}
