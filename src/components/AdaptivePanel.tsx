import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { registerOpenPanel } from "../lib/openPanels";
import {
  AnimatePresence,
  animate,
  m,
  useDragControls,
  useMotionValue,
  useTransform,
  type PanInfo,
} from "motion/react";
import { useIsDesktop } from "../hooks/useMediaQuery";
import {
  EASE_CLINICAL,
  FADE,
  FADE_EXIT,
  SPRING_SHEET,
  shouldDismissSheet,
} from "../lib/motion";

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

interface SheetDragContextValue {
  /** Starts a drag-to-dismiss gesture (mobile bottom sheet only). */
  startDrag: (event: ReactPointerEvent) => void;
  /** True when the panel renders as a draggable bottom sheet. */
  draggable: boolean;
}

const SheetDragContext = createContext<SheetDragContextValue>({
  startDrag: () => undefined,
  draggable: false,
});

/** Lets panel headers act as a drag handle for the mobile bottom sheet. */
export function useSheetDrag(): SheetDragContextValue {
  return useContext(SheetDragContext);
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

  const isDesktop = useIsDesktop();
  const isDialog = variant === "dialog";
  const isSheet = !isDesktop;

  const dragControls = useDragControls();
  const dragOffset = useMotionValue(0);
  const backdropDragOpacity = useTransform(dragOffset, [0, 320], [1, 0.35]);

  useEffect(() => {
    if (!open) return;
    return registerOpenPanel();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    dragOffset.set(0);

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
  }, [open, dragOffset]);

  const startDrag = useCallback(
    (event: ReactPointerEvent) => {
      if (!isSheet) return;
      // Prevent text selection while dragging with a mouse/pen.
      event.preventDefault();
      dragControls.start(event);
    },
    [dragControls, isSheet],
  );

  const handleDrag = (_: unknown, info: PanInfo): void => {
    dragOffset.set(Math.max(0, info.offset.y));
  };

  const handleDragEnd = (_: unknown, info: PanInfo): void => {
    if (shouldDismissSheet(info.offset.y, info.velocity.y)) {
      onCloseRef.current();
      return;
    }
    animate(dragOffset, 0, SPRING_SHEET);
  };

  const panelMotion = isSheet
    ? {
        initial: { y: "100%" },
        animate: { y: 0, transition: SPRING_SHEET },
        exit: { y: "100%", transition: { ...SPRING_SHEET, restDelta: 0.5 } },
      }
    : isDialog
      ? {
          initial: { opacity: 0, scale: 0.97 },
          animate: { opacity: 1, scale: 1, transition: { duration: 0.18, ease: EASE_CLINICAL } },
          exit: { opacity: 0, scale: 0.98, transition: FADE_EXIT },
        }
      : {
          initial: { x: "100%" },
          animate: { x: 0, transition: SPRING_SHEET },
          exit: { x: "100%", transition: { ...SPRING_SHEET, restDelta: 0.5 } },
        };

  return (
    <AnimatePresence>
      {open ? (
        <div
          key="adaptive-panel"
          className={`fixed inset-0 z-50 flex flex-col justify-end ${
            isDialog
              ? "lg:items-center lg:justify-center lg:p-xl"
              : "lg:flex-row lg:justify-end lg:items-stretch"
          }`}
        >
          <m.div className="absolute inset-0" style={{ opacity: backdropDragOpacity }}>
            <m.div
              aria-hidden="true"
              className="absolute inset-0 bg-on-surface/40 backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: FADE }}
              exit={{ opacity: 0, transition: FADE_EXIT }}
              onClick={() => onClose()}
            />
          </m.div>

          <SheetDragContext.Provider value={{ startDrag, draggable: isSheet }}>
            <m.section
              ref={panelRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-labelledby={labelledBy}
              {...panelMotion}
              drag={isSheet ? "y" : false}
              dragControls={dragControls}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0.05, bottom: 0.9 }}
              dragMomentum={false}
              onDrag={handleDrag}
              onDragEnd={handleDragEnd}
              className={`relative w-full max-w-[520px] mx-auto bg-surface-card border-t border-outline shadow-[0_-8px_24px_rgba(15,23,42,0.12)] px-page-margin pt-sm pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] flex flex-col max-h-[90vh] overflow-hidden overscroll-contain outline-none rounded-t-[20px] will-change-transform ${
                isDialog
                  ? `lg:w-full ${dialogMaxWidthClass} lg:h-auto lg:max-h-[85vh] lg:rounded-lg lg:border lg:border-outline lg:shadow-[0_16px_40px_rgba(15,23,42,0.16)] lg:mx-auto lg:p-lg lg:pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]`
                  : `${drawerWidthClass} lg:max-w-none lg:mx-0 lg:h-screen lg:max-h-screen lg:rounded-none lg:border-t-0 lg:border-l lg:border-outline lg:shadow-[-8px_0_24px_rgba(15,23,42,0.10)] lg:p-lg lg:pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]`
              } ${contentClassName}`}
            >
              <div
                className="-mt-sm -mx-page-margin pt-sm pb-xs shrink-0 touch-none cursor-grab active:cursor-grabbing lg:hidden"
                onPointerDown={startDrag}
                aria-hidden="true"
              >
                <div className="w-10 h-1 bg-outline-dashed rounded-full mx-auto" />
              </div>
              {children}
            </m.section>
          </SheetDragContext.Provider>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
