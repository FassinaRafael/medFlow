import { useEffect, type ReactNode } from "react";

interface AdaptivePanelProps {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  children: ReactNode;
  contentClassName?: string;
}

export function AdaptivePanel({
  open,
  onClose,
  labelledBy,
  children,
  contentClassName = "gap-md",
}: AdaptivePanelProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/40 backdrop-blur-[2px] flex flex-col justify-end lg:flex-row lg:justify-end lg:items-stretch animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className={`w-full max-w-[520px] mx-auto bg-surface-card border-t border-outline shadow-[0_-8px_24px_rgba(15,23,42,0.12)] px-page-margin pt-sm pb-xl pb-safe flex flex-col max-h-[90vh] overflow-y-auto animate-sheet-up rounded-t-[20px] lg:w-[360px] lg:max-w-none lg:mx-0 lg:h-screen lg:max-h-screen lg:rounded-none lg:border-t-0 lg:border-l lg:border-outline lg:shadow-[-8px_0_24px_rgba(15,23,42,0.10)] lg:p-lg lg:animate-drawer-in ${contentClassName}`}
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
