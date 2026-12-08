import { useEffect, useRef, type ReactNode } from "react";

interface AdaptivePanelProps {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  children: ReactNode;
  contentClassName?: string;
  variant?: "drawer" | "dialog";
  drawerWidthClass?: string;
  dialogMaxWidthClass?: string;
}

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null || el.getClientRects().length > 0,
  );
}

export function AdaptivePanel({
  open,
  onClose,
  labelledBy,
  children,
  contentClassName = "gap-md",
  variant = "drawer",
  drawerWidthClass = "lg:w-[360px]",
  dialogMaxWidthClass = "lg:max-w-[520px]",
}: AdaptivePanelProps) {
  const panelRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // Move focus into the panel on open
    const focusTimer = window.requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = getFocusableElements(panel);
      if (focusable.length > 0) {
        focusable[0].focus();
      } else {
        panel.focus();
      }
    });

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key === "Tab") {
        const panel = panelRef.current;
        if (!panel) return;
        const focusable = getFocusableElements(panel);
        if (focusable.length === 0) {
          event.preventDefault();
          panel.focus();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;

        if (event.shiftKey) {
          if (active === first || !panel.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last || !panel.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus();
      }
    };
  }, [open]);

  if (!open) return null;

  const isDialog = variant === "dialog";

  return (
    <div
      className={`fixed inset-0 z-50 bg-on-surface/40 backdrop-blur-[2px] flex flex-col justify-end animate-fade-in ${
        isDialog
          ? "lg:items-center lg:justify-center lg:p-xl"
          : "lg:flex-row lg:justify-end lg:items-stretch"
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className={`w-full max-w-[520px] mx-auto bg-surface-card border-t border-outline shadow-[0_-8px_24px_rgba(15,23,42,0.12)] px-page-margin pt-sm pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] flex flex-col max-h-[90vh] overflow-hidden overscroll-contain outline-none animate-sheet-up rounded-t-[20px] ${
          isDialog
            ? `lg:w-full ${dialogMaxWidthClass} lg:h-auto lg:max-h-[85vh] lg:rounded-lg lg:border lg:border-outline lg:shadow-[0_16px_40px_rgba(15,23,42,0.16)] lg:mx-auto lg:p-lg lg:pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] lg:animate-fade-in`
            : `${drawerWidthClass} lg:max-w-none lg:mx-0 lg:h-screen lg:max-h-screen lg:rounded-none lg:border-t-0 lg:border-l lg:border-outline lg:shadow-[-8px_0_24px_rgba(15,23,42,0.10)] lg:p-lg lg:pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] lg:animate-drawer-in`
        } ${contentClassName}`}
      >
        <div
          className="w-10 h-1 bg-outline-dashed rounded-full mx-auto shrink-0 lg:hidden"
          aria-hidden="true"
        />
        {children}
      </section>
    </div>
  );
}
