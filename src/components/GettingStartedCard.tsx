import { m } from "motion/react";
import { PartyPopper, Plus, X } from "lucide-react";
import type { WeekParity } from "../types/domain";
import type { GettingStartedProgress, GettingStartedStepId } from "../lib/onboardingEngine";
import { AnimatedCheck } from "./MotionPrimitives";
import { SPRING_SNAPPY } from "../lib/motion";

interface GettingStartedCardProps {
  progress: GettingStartedProgress;
  weekParity: WeekParity;
  onConfirmParity: () => void;
  onSwapParity: () => void;
  onAddExam: () => void;
  onDismiss: () => void;
}

const STEP_TITLES: Record<GettingStartedStepId, string> = {
  own_schedule: "Coloque sua grade no app",
  week_parity: "Confira a semana A/B",
  first_exam: "Cadastre sua primeira prova",
  first_study_window: "Planeje uma janela livre",
};

const parityLabel = (parity: WeekParity): string => (parity === "week_a" ? "Semana A" : "Semana B");

const secondaryButton =
  "inline-flex items-center gap-xs px-sm py-xs min-h-[36px] rounded-md bg-surface-card text-on-surface border border-outline font-label text-label-md transition-colors duration-120 ease-out hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
const primaryButton =
  "inline-flex items-center gap-xs px-sm py-xs min-h-[36px] rounded-md bg-primary text-on-primary font-label text-label-md transition-opacity duration-120 ease-out hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

/** "Primeiros passos" checklist on Today; ticks itself from the user's own data. */
export function GettingStartedCard({
  progress,
  weekParity,
  onConfirmParity,
  onSwapParity,
  onAddExam,
  onDismiss,
}: GettingStartedCardProps) {
  const { steps, doneCount, total, allDone } = progress;
  const otherParity: WeekParity = weekParity === "week_a" ? "week_b" : "week_a";

  const renderDetail = (id: GettingStartedStepId) => {
    switch (id) {
      case "week_parity":
        return (
          <>
            <p className="font-body text-body-md text-on-surface-secondary">
              Hoje o app mostra a <strong>{parityLabel(weekParity)}</strong>. Está certo?
            </p>
            <div className="flex flex-wrap gap-xs">
              <button type="button" onClick={onConfirmParity} className={primaryButton}>
                Sim, está certo
              </button>
              <button type="button" onClick={onSwapParity} className={secondaryButton}>
                Trocar para {parityLabel(otherParity)}
              </button>
            </div>
          </>
        );
      case "first_exam":
        return (
          <>
            <p className="font-body text-body-md text-on-surface-secondary">
              A preparação para a véspera e a prioridade dos estudos usam a data da prova.
            </p>
            <div>
              <button type="button" onClick={onAddExam} className={secondaryButton}>
                <Plus className="w-3.5 h-3.5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Adicionar prova</span>
              </button>
            </div>
          </>
        );
      case "first_study_window":
        return (
          <p className="font-body text-body-md text-on-surface-secondary">
            Toque numa janela livre na Linha do Tempo e escolha o que estudar. O timer de foco
            fica lá.
          </p>
        );
      default:
        return null;
    }
  };

  if (allDone) {
    return (
      <section
        aria-label="Primeiros passos concluídos"
        className="bg-primary-container border border-primary/20 rounded-lg px-page-margin py-md flex items-center justify-between gap-md"
      >
        <div className="flex items-center gap-md min-w-0">
          <PartyPopper className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <div className="flex flex-col gap-0.5 min-w-0">
            <h2 className="font-title text-title-md text-on-surface">Tudo pronto</h2>
            <p className="font-body text-body-md text-on-surface-secondary">
              Sua grade, provas e estudos já estão no MedFlow.
            </p>
          </div>
        </div>
        <button type="button" onClick={onDismiss} className={secondaryButton}>
          Fechar
        </button>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="getting-started-title"
      className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-page-margin flex flex-col gap-md"
    >
      <header className="flex items-start justify-between gap-sm">
        <div className="flex flex-col gap-0.5">
          <h2 id="getting-started-title" className="font-title text-title-md text-on-surface">
            Primeiros passos
          </h2>
          <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
            {doneCount} de {total} concluídos
          </span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dispensar primeiros passos"
          className="inline-flex items-center justify-center w-10 h-10 -mr-sm -mt-sm rounded-md text-on-surface-secondary transition-colors duration-120 ease-out hover:bg-surface-subtle hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </header>

      <div className="h-1 rounded-full bg-surface-subtle overflow-hidden" aria-hidden="true">
        <m.div
          className="h-full bg-primary rounded-full"
          initial={false}
          animate={{ width: `${(doneCount / total) * 100}%` }}
          transition={SPRING_SNAPPY}
        />
      </div>

      <ol className="flex flex-col gap-sm">
        {steps.map(({ id, done }) => (
          <li key={id} className="flex items-start gap-sm">
            <span
              className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                done ? "bg-primary border border-primary" : "bg-surface border border-outline-dashed"
              }`}
            >
              <AnimatedCheck checked={done} className="w-3 h-3 text-on-primary" strokeWidth={2} />
            </span>
            <div className="flex flex-col gap-xs min-w-0 flex-1">
              <span
                className={`font-label text-label-md ${
                  done ? "text-on-surface-secondary line-through" : "text-on-surface"
                }`}
              >
                {STEP_TITLES[id]}
                <span className="sr-only">{done ? " (concluído)" : " (pendente)"}</span>
              </span>
              {!done ? renderDetail(id) : null}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
