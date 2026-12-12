import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useRetainedValue } from "../hooks/useRetainedValue";
import { FADE_EXIT, SPRING_SNAPPY } from "../lib/motion";

export interface ToastMessage {
  id: number;
  kind: "success" | "error";
  message: string;
}

interface ToastBannerProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
  hasBottomTabBar: boolean;
}

export function ToastBanner({ toast, onDismiss }: ToastBannerProps) {
  // The live region stays mounted so screen readers announce every new toast.
  const lastToast = useRetainedValue(toast);
  const isErrorRegion = lastToast?.kind === "error";

  return (
    <div
      role={isErrorRegion ? "alert" : "status"}
      aria-live={isErrorRegion ? "assertive" : "polite"}
      className="fixed z-40 top-[calc(1rem+env(safe-area-inset-top,0px))] left-4 right-4 lg:left-auto lg:right-6 lg:w-[380px] pointer-events-none"
    >
      <AnimatePresence mode="wait" initial={false}>
        {toast ? (
          <m.div
            key={toast.id}
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: SPRING_SNAPPY }}
            exit={{ opacity: 0, y: -8, scale: 0.98, transition: FADE_EXIT }}
            className={`pointer-events-auto flex items-center gap-sm px-md py-sm rounded-lg border shadow-[0_10px_28px_rgba(15,23,42,0.14)] ${
              toast.kind === "error"
                ? "bg-error-container border-error/40 text-error"
                : "bg-surface-card border-outline text-on-surface"
            }`}
          >
            {toast.kind === "error" ? (
              <AlertCircle
                className="w-4 h-4 text-error shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2
                className="w-4 h-4 text-on-practice-container shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            )}
            <p className="flex-1 min-w-0 font-body text-body-md leading-snug">{toast.message}</p>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Fechar notificação"
              className="w-7 h-7 rounded-md flex items-center justify-center text-on-surface-secondary hover:bg-surface-subtle shrink-0"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </m.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
