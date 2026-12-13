import { useState } from "react";
import { CalendarRange } from "lucide-react";
import { OVERDUE_REDISTRIBUTION_DAILY_LIMIT } from "../lib/overdueReviewsEngine";

interface OverdueReviewsCalloutProps {
  overdueCount: number;
  onRedistribute: () => Promise<void>;
}

/** Offers to spread a backlog of overdue reviews over the next days in one tap. */
export function OverdueReviewsCallout({
  overdueCount,
  onRedistribute,
}: OverdueReviewsCalloutProps) {
  const [busy, setBusy] = useState(false);

  return (
    <div className="bg-warning-container border border-outline rounded-lg p-md flex flex-col gap-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-xxs min-w-0">
        <p className="font-body text-body-medium text-on-surface tabular-nums">
          {overdueCount} revisões atrasadas acumuladas
        </p>
        <p className="font-label text-label-sm text-on-surface-secondary">
          Distribuímos em até {OVERDUE_REDISTRIBUTION_DAILY_LIMIT} por dia a
          partir de hoje, provas mais próximas primeiro.
        </p>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void onRedistribute().finally(() => setBusy(false));
        }}
        className="inline-flex items-center justify-center gap-xs min-h-[40px] lg:min-h-[32px] px-md rounded-sm bg-surface-card border border-outline font-label text-label-md text-primary hover:bg-primary-container shrink-0 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <CalendarRange
          className="w-4 h-4 shrink-0"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <span>Reorganizar atrasadas</span>
      </button>
    </div>
  );
}
