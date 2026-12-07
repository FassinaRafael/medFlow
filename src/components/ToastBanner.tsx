import { AlertCircle, CheckCircle2, X } from "lucide-react";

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

export function ToastBanner({
  toast,
  onDismiss,
  hasBottomTabBar,
}: ToastBannerProps) {
  if (!toast) return null;

  const isError = toast.kind === "error";

  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      className={`fixed z-50 left-4 right-4 lg:left-auto lg:right-6 lg:bottom-6 lg:w-[380px] pointer-events-auto ${
        hasBottomTabBar
          ? "bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))]"
          : "bottom-[calc(1rem+env(safe-area-inset-bottom,0px))]"
      }`}
    >
      <div
        className={`flex items-center gap-sm px-md py-sm rounded-lg border shadow-[0_10px_28px_rgba(15,23,42,0.14)] ${
          isError
            ? "bg-error-container border-error/40 text-error"
            : "bg-surface-card border-outline text-on-surface"
        }`}
      >
        {isError ? (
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
        <p className="flex-1 min-w-0 font-body text-body-md leading-snug">
          {toast.message}
        </p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Fechar notificação"
          className="w-7 h-7 rounded-md flex items-center justify-center text-on-surface-secondary hover:bg-surface-subtle shrink-0"
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
