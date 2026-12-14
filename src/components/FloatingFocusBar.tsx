import { useState } from "react";
import { CheckCircle2, Maximize2, Pause, Play, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import type { FocusTimerController } from "../hooks/useFocusTimer";
import { useIsDesktop } from "../hooks/useMediaQuery";
import { formatFocusClock } from "../lib/focusTimerEngine";
import { FADE_EXIT, SPRING_SNAPPY } from "../lib/motion";
import { useAnyPanelOpen } from "../lib/openPanels";
import { FirstUseHint } from "./FirstUseHint";

interface FloatingFocusBarProps {
  controller: FocusTimerController;
  visible: boolean;
  hasBottomTabBar: boolean;
  isReadOnly: boolean;
  onExpand: () => void;
  onFinish: () => Promise<void>;
}

export function FloatingFocusBar({
  controller,
  visible,
  hasBottomTabBar,
  isReadOnly,
  onExpand,
  onFinish,
}: FloatingFocusBarProps) {
  const isDesktop = useIsDesktop();
  const anyPanelOpen = useAnyPanelOpen();
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [finishing, setFinishing] = useState(false);

  const { state, snapshot } = controller;
  const shouldShow = visible && snapshot.hasSession && (isDesktop || !anyPanelOpen);

  const clock = formatFocusClock(snapshot.displaySeconds);
  const label = snapshot.isCompleted
    ? "Tempo concluído!"
    : state.blockTitle || "Sessão de foco";

  const handleDiscard = (): void => {
    if (snapshot.elapsedSeconds >= 60 && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    controller.clear();
  };

  const handleFinish = async (): Promise<void> => {
    if (isReadOnly || finishing || snapshot.elapsedSeconds === 0) return;
    setFinishing(true);
    setConfirmDiscard(false);
    try {
      await onFinish();
    } finally {
      setFinishing(false);
    }
  };

  return (
    <AnimatePresence>
      {shouldShow ? (
        <m.aside
          key="floating-focus-bar"
          aria-label="Cronômetro de foco ativo"
          initial={{ opacity: 0, y: 16, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1, transition: SPRING_SNAPPY }}
          exit={{ opacity: 0, y: 12, scale: 0.97, transition: FADE_EXIT }}
          className={`fixed z-40 bg-surface-card border border-outline rounded-lg shadow-[0_10px_28px_rgba(15,23,42,0.14)] overflow-hidden ${
            isDesktop
              ? "bottom-6 right-6 w-[348px]"
              : hasBottomTabBar
                ? "left-3 right-3 bottom-[calc(var(--spacing-tab-bar)+0.5rem+env(safe-area-inset-bottom,0px))]"
                : "left-3 right-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))]"
          }`}
        >
          {snapshot.progressRatio !== null ? (
            <div className="h-0.5 w-full bg-surface-subtle overflow-hidden" aria-hidden="true">
              <div
                className={`h-full transition-[width] duration-300 ease-out ${
                  snapshot.isCompleted ? "bg-practice" : "bg-primary"
                }`}
                style={{ width: `${Math.round(snapshot.progressRatio * 100)}%` }}
              />
            </div>
          ) : null}

          <FirstUseHint id="focus_floating_bar" when layer="overlay" embedded>
            O foco continua contando enquanto você usa o app. Toque no relógio para voltar ao modo
            foco.
          </FirstUseHint>

          <div className="px-md py-sm flex items-center gap-sm">
            <button
              type="button"
              onClick={onExpand}
              className="flex-1 min-w-0 flex items-center gap-sm text-left rounded-sm py-xxs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              aria-label={`Abrir modo foco (${clock})`}
            >
              <span
                aria-hidden="true"
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  snapshot.isCompleted
                    ? "bg-practice"
                    : snapshot.isRunning
                      ? "bg-primary animate-pulse motion-reduce:animate-none"
                      : "bg-warning"
                }`}
              />
              <span className="font-title text-title-md text-on-surface tabular-nums shrink-0">
                {clock}
              </span>
              <span className="font-body text-body-md text-on-surface-secondary truncate flex-1">
                {label}
              </span>
              <Maximize2
                className="w-3.5 h-3.5 text-on-surface-muted shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </button>

            <div className="flex items-center gap-xs shrink-0">
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscard(false);
                  controller.toggle();
                }}
                aria-label={snapshot.isRunning ? "Pausar foco" : "Retomar foco"}
                className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-primary text-on-primary hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {snapshot.isRunning ? (
                  <Pause className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Play className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>

              {!isReadOnly && snapshot.elapsedSeconds > 0 ? (
                <button
                  type="button"
                  disabled={finishing}
                  onClick={() => void handleFinish()}
                  aria-label="Finalizar e registrar tempo estudado"
                  title="Finalizar e registrar tempo estudado"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-primary-container text-primary hover:opacity-85 disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              ) : null}

              {confirmDiscard ? (
                <button
                  type="button"
                  onClick={handleDiscard}
                  className="px-sm h-9 rounded-md bg-error text-on-error font-label text-label-sm hover:opacity-90"
                >
                  Descartar?
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleDiscard}
                  aria-label="Descartar sessão de foco"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-surface-subtle text-on-surface-secondary hover:bg-error-container hover:text-error focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </m.aside>
      ) : null}
    </AnimatePresence>
  );
}
