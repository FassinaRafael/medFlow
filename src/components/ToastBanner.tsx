import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useRetainedValue } from "../hooks/useRetainedValue";
import { useIsDesktop } from "../hooks/useMediaQuery";
import { FADE_EXIT, SPRING_SNAPPY } from "../lib/motion";
import { useAnyPanelOpen } from "../lib/openPanels";

export interface ToastAction {
  label: string;
  onAction: () => void;
}

export interface ToastMessage {
  id: number;
  kind: "success" | "error";
  message: string;
  /** Optional inline action (e.g. "Desfazer"). Clicking it also dismisses the toast. */
  action?: ToastAction;
}

interface ToastBannerProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
  hasBottomTabBar: boolean;
}

export function ToastBanner({ toast, onDismiss, hasBottomTabBar }: ToastBannerProps) {
  // The live region stays mounted so screen readers announce every new toast.
  const lastToast = useRetainedValue(toast);
  const isErrorRegion = lastToast?.kind === "error";
  const isDesktop = useIsDesktop();
  const anyPanelOpen = useAnyPanelOpen();
  // Mobile: sit above the tab bar, within thumb reach. With a sheet open, stay on
  // top so the toast never covers the sheet's own actions.
  const atBottom = !isDesktop && hasBottomTabBar && !anyPanelOpen;
  const offsetY = atBottom ? 12 : -12;

  return (
    <div
      role={isErrorRegion ? "alert" : "status"}
      aria-live={isErrorRegion ? "assertive" : "polite"}
      className={`fixed z-[60] left-4 right-4 lg:left-auto lg:right-6 lg:w-[380px] pointer-events-none ${
        atBottom
          ? "bottom-[calc(var(--spacing-tab-bar)+0.75rem+env(safe-area-inset-bottom,0px))]"
          : "top-[calc(1rem+env(safe-area-inset-top,0px))]"
      }`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {toast ? (
          <m.div
            key={toast.id}
            initial={{ opacity: 0, y: offsetY, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: SPRING_SNAPPY }}
            exit={{ opacity: 0, y: offsetY * 0.66, scale: 0.98, transition: FADE_EXIT }}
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
            {toast.action ? (
              <button
                type="button"
                onClick={() => {
                  toast.action?.onAction();
                  onDismiss();
                }}
                className="shrink-0 min-h-[32px] px-sm rounded-md font-label text-label-md text-primary hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {toast.action.label}
              </button>
            ) : null}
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
