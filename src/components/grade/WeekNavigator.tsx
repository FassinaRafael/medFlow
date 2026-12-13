import { ChevronLeft, ChevronRight } from "lucide-react";

export interface WeekNavigatorProps {
  rangeLabel: string;
  parityLabel: string;
  isAnchorWeek: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
  layout: "toolbar" | "bar";
}

/** "Hoje ‹ ›" week navigation; `bar` is the full-width mobile variant with the range label. */
export function WeekNavigator({
  rangeLabel,
  parityLabel,
  isAnchorWeek,
  onPrevious,
  onNext,
  onToday,
  layout,
}: WeekNavigatorProps) {
  const iconButton =
    "inline-flex items-center justify-center w-10 h-10 lg:w-9 lg:h-9 shrink-0 bg-surface-card text-on-surface-secondary border border-outline rounded-md transition-colors duration-120 ease-out hover:bg-surface-subtle hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
  const todayButton = (
    <button
      type="button"
      onClick={onToday}
      disabled={isAnchorWeek}
      aria-label="Hoje: voltar para a semana atual"
      aria-keyshortcuts="T"
      title="Ir para a semana atual (T)"
      className="inline-flex items-center px-md min-h-[40px] lg:min-h-[36px] shrink-0 bg-surface-card text-on-surface border border-outline rounded-md font-label text-body-medium transition-colors duration-120 ease-out hover:bg-surface-subtle disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-surface-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      Hoje
    </button>
  );
  const previous = (
    <button
      type="button"
      onClick={onPrevious}
      aria-label="Semana anterior"
      aria-keyshortcuts="ArrowLeft"
      title="Semana anterior (←)"
      className={iconButton}
    >
      <ChevronLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
  const next = (
    <button
      type="button"
      onClick={onNext}
      aria-label="Próxima semana"
      aria-keyshortcuts="ArrowRight"
      title="Próxima semana (→)"
      className={iconButton}
    >
      <ChevronRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
    </button>
  );

  if (layout === "toolbar") {
    return (
      <nav aria-label="Navegação semanal" className="flex items-center gap-xs">
        {todayButton}
        {previous}
        {next}
      </nav>
    );
  }

  return (
    <nav aria-label="Navegação semanal" className="flex items-center gap-sm">
      {previous}
      <div className="flex-1 min-w-0 flex flex-col items-center" aria-live="polite">
        <span className="font-title text-title-md text-on-surface tabular-nums truncate">
          {rangeLabel}
        </span>
        <span className="font-label text-label-sm text-on-surface-secondary">{parityLabel}</span>
      </div>
      {next}
      {todayButton}
    </nav>
  );
}
