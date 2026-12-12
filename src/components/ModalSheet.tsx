import { useId, type ReactNode } from "react";
import { X } from "lucide-react";
import { AdaptivePanel, useSheetDrag } from "./AdaptivePanel";

interface ModalSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function ModalSheet({ open, onClose, title, subtitle, children }: ModalSheetProps) {
  const titleId = useId();

  return (
    <AdaptivePanel open={open} onClose={onClose} labelledBy={titleId} contentClassName="gap-md">
      <ModalSheetBody titleId={titleId} title={title} subtitle={subtitle} onClose={onClose}>
        {children}
      </ModalSheetBody>
    </AdaptivePanel>
  );
}

function ModalSheetBody({
  titleId,
  title,
  subtitle,
  onClose,
  children,
}: {
  titleId: string;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { startDrag, draggable } = useSheetDrag();

  return (
    <>
      <header
        className={`flex items-start justify-between gap-sm shrink-0 ${draggable ? "touch-none" : ""}`}
        onPointerDown={(event) => {
          if ((event.target as HTMLElement).closest("button, a, input, select, textarea")) return;
          startDrag(event);
        }}
      >
        <div className="flex flex-col gap-xs min-w-0">
          <h2
            id={titleId}
            className="font-headline text-headline-lg text-on-surface text-balance line-clamp-2 break-words"
          >
            {title}
          </h2>
          {subtitle ? (
            <p className="font-body text-body-md text-on-surface-secondary tabular-nums">
              {subtitle}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar janela"
          className="inline-flex items-center justify-center w-10 h-10 lg:w-9 lg:h-9 bg-surface-card text-on-surface-secondary border border-outline rounded-md shrink-0 transition-colors duration-120 ease-out hover:bg-surface-subtle hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain -mx-1 px-1">
        {children}
      </div>
    </>
  );
}
