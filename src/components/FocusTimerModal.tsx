import { useEffect, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { ModalSheet } from "./ModalSheet";

interface FocusTimerModalProps {
  open: boolean;
  windowLabel: string;
  onClose: () => void;
}

export function FocusTimerModal({ open, windowLabel, onClose }: FocusTimerModalProps) {
  const [presetMinutes, setPresetMinutes] = useState<25 | 50>(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!open) {
      setRunning(false);
    } else {
      setRunning(false);
      setSecondsLeft(presetMinutes * 60);
    }
  }, [open, windowLabel]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const handleSelectPreset = (minutes: 25 | 50): void => {
    setRunning(false);
    setPresetMinutes(minutes);
    setSecondsLeft(minutes * 60);
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Bloco de foco"
      subtitle={windowLabel || "Revisão dirigida na janela livre"}
    >
      <div className="flex flex-col items-center gap-lg py-md">
        <div role="tablist" aria-label="Duração do bloco de foco" className="inline-flex p-xs bg-surface-subtle border border-outline rounded-md gap-xs">
          {([25, 50] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={presetMinutes === m}
              onClick={() => handleSelectPreset(m)}
              className={`px-md py-xs min-h-[40px] inline-flex items-center rounded-sm font-label text-body-medium tabular-nums transition-colors duration-120 ease-out ${
                presetMinutes === m
                  ? "bg-surface-card text-on-surface shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                  : "text-on-surface-secondary hover:text-on-surface"
              }`}
            >
              {m} min
            </button>
          ))}
        </div>

        <div className="text-[44px] leading-none font-semibold tracking-tight text-on-surface tabular-nums">
          {mins}:{secs}
        </div>

        <div className="flex items-center gap-sm w-full">
          <button
            type="button"
            onClick={() => {
              if (secondsLeft === 0) {
                setSecondsLeft(presetMinutes * 60);
                setRunning(true);
              } else {
                setRunning((r) => !r);
              }
            }}
            className="flex-1 inline-flex items-center justify-center gap-xs px-page-margin py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90"
          >
            {running ? (
              <>
                <Pause className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Pausar</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{secondsLeft === 0 ? "Reiniciar" : "Iniciar"}</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setSecondsLeft(presetMinutes * 60);
            }}
            aria-label="Reiniciar temporizador"
            className="inline-flex items-center justify-center w-10 h-10 bg-surface-card text-on-surface-secondary border border-outline rounded-md transition-colors duration-120 ease-out hover:bg-surface-subtle hover:text-on-surface"
          >
            <RotateCcw className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>
    </ModalSheet>
  );
}
