import { useEffect, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Bell,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  ChevronRight,
  Compass,
  FlaskConical,
  PencilLine,
  ScanLine,
  Stethoscope,
  X,
} from "lucide-react";
import type { WeekParity } from "../types/domain";
import { AdaptivePanel } from "./AdaptivePanel";
import { FADE, FADE_EXIT } from "../lib/motion";

interface OnboardingTourModalProps {
  open: boolean;
  isSignedIn: boolean;
  /** The user already has a non-demo period (tour reopened from Settings, etc.). */
  hasOwnSchedule: boolean;
  /** Current effective parity; only used when `hasOwnSchedule`. */
  weekParity?: WeekParity;
  onSelectWeekParity?: (parity: WeekParity) => void;
  onComplete: () => void;
  onStartImport: () => void;
  onCreateSemester: () => void;
}

const STEP_TITLES = [
  "Sua rotina do curso num lugar só",
  "Semana A e Semana B",
  "Como você quer começar?",
] as const;

const TOTAL_STEPS = STEP_TITLES.length;

const FEATURES = [
  {
    icon: CalendarCheck,
    title: "Hoje",
    body: "Aulas do dia, próxima prática com Maps e janelas livres para estudar com foco.",
  },
  {
    icon: CalendarDays,
    title: "Grade",
    body: "Grade quinzenal ou mensal. Toque na aula para marcar presença e checklist.",
  },
  {
    icon: BookOpen,
    title: "Estudos",
    body: "Registre o que estudou e o app agenda 3 revisões em etapas. Revisou tudo, o tema fica dominado.",
  },
  {
    icon: Stethoscope,
    title: "Prática",
    body: "Caderno clínico com modelos (anamnese, SOAP) e dúvidas para pesquisar.",
  },
] as const;

export function OnboardingTourModal({
  open,
  isSignedIn,
  hasOwnSchedule,
  weekParity,
  onSelectWeekParity,
  onComplete,
  onStartImport,
  onCreateSemester,
}: OnboardingTourModalProps) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (open) {
      setStep(0);
    }
  }, [open]);

  const isLastStep = step === TOTAL_STEPS - 1;
  const canPickParity = hasOwnSchedule && weekParity !== undefined && onSelectWeekParity;

  const finishWith = (action?: () => void) => (): void => {
    onComplete();
    action?.();
  };

  return (
    <AdaptivePanel
      open={open}
      onClose={onComplete}
      labelledBy="onboarding-title"
      contentClassName="gap-lg"
      variant="dialog"
    >
      <header className="flex items-start justify-between gap-sm shrink-0">
        <div className="flex items-center gap-sm">
          <div className="w-9 h-9 rounded-md bg-primary-container text-primary flex items-center justify-center shrink-0">
            <Compass className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="flex flex-col">
            <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
              Passo {step + 1} de {TOTAL_STEPS}
            </span>
            <h2 id="onboarding-title" className="font-title text-title-md text-on-surface">
              Boas-vindas ao MedFlow
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-xs shrink-0">
          {!isLastStep ? (
            <button
              type="button"
              onClick={() => setStep(TOTAL_STEPS - 1)}
              className="px-sm py-xs min-h-[40px] inline-flex items-center rounded-md font-label text-label-md text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface transition-colors duration-120 ease-out"
            >
              Pular
            </button>
          ) : null}
          <button
            type="button"
            onClick={onComplete}
            aria-label="Fechar tutorial"
            className="inline-flex items-center justify-center w-10 h-10 lg:w-8 lg:h-8 bg-surface-card text-on-surface-secondary border border-outline rounded-md hover:bg-surface-subtle hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div
        className="grid gap-xs shrink-0"
        style={{ gridTemplateColumns: `repeat(${TOTAL_STEPS}, minmax(0, 1fr))` }}
        aria-hidden="true"
      >
        {STEP_TITLES.map((title, idx) => (
          <div
            key={title}
            className={`h-1 rounded-full transition-colors duration-120 ease-out ${
              idx <= step ? "bg-primary" : "bg-surface-subtle"
            }`}
          />
        ))}
      </div>

      <p className="sr-only" aria-live="polite">
        Passo {step + 1} de {TOTAL_STEPS}: {STEP_TITLES[step]}
      </p>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain -mx-1 px-1">
        <AnimatePresence mode="wait" initial={false}>
          <m.div
            key={step}
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0, transition: FADE }}
            exit={{ opacity: 0, transition: FADE_EXIT }}
            className="flex flex-col gap-md"
          >
            <h3 className="font-title text-title-md text-on-surface">{STEP_TITLES[step]}</h3>

            {step === 0 ? (
              <>
                <p className="font-body text-body-md text-on-surface-secondary leading-relaxed">
                  Grade, estudos e prática organizados em quatro abas:
                </p>
                <ul className="flex flex-col gap-sm">
                  {FEATURES.map(({ icon: Icon, title, body }) => (
                    <li
                      key={title}
                      className="bg-surface-card border border-outline rounded-lg p-md flex items-start gap-md"
                    >
                      <div className="w-8 h-8 rounded-md bg-primary-container text-primary flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                      </div>
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="font-label text-label-md text-on-surface">{title}</span>
                        <span className="font-body text-body-md text-on-surface-secondary">
                          {body}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}

            {step === 1 ? (
              <>
                <p className="font-body text-body-md text-on-surface-secondary leading-relaxed">
                  Sua grade se repete a cada duas semanas. Algumas aulas só acontecem na{" "}
                  <strong>Semana A</strong>, outras só na <strong>Semana B</strong>. O MedFlow
                  calcula a semana pela data de início do período.
                </p>

                <div className="grid grid-cols-2 gap-sm tabular-nums">
                  <div className="bg-surface-card border border-outline rounded-lg overflow-hidden flex">
                    <div className="w-[3px] shrink-0 bg-practice" aria-hidden="true" />
                    <div className="p-sm flex flex-col gap-0.5">
                      <span className="font-label text-label-sm text-on-practice-container">
                        Só na Semana A
                      </span>
                      <span className="font-body text-body-md text-on-surface">Seg · Prática 07:00</span>
                    </div>
                  </div>
                  <div className="bg-surface-card border border-outline rounded-lg overflow-hidden flex">
                    <div className="w-[3px] shrink-0 bg-theory" aria-hidden="true" />
                    <div className="p-sm flex flex-col gap-0.5">
                      <span className="font-label text-label-sm text-theory">Só na Semana B</span>
                      <span className="font-body text-body-md text-on-surface">Seg · Teórica 08:00</span>
                    </div>
                  </div>
                </div>

                {canPickParity ? (
                  <div className="bg-surface border border-outline rounded-lg p-md flex flex-col gap-sm">
                    <span className="font-label text-label-md text-on-surface">
                      Confira: esta semana é…
                    </span>
                    <div className="grid grid-cols-2 gap-xs" role="group" aria-label="Semana atual">
                      {(["week_a", "week_b"] as const).map((parity) => {
                        const selected = weekParity === parity;
                        return (
                          <button
                            key={parity}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => onSelectWeekParity(parity)}
                            className={`min-h-[40px] rounded-md font-label text-body-medium border transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                              selected
                                ? "bg-primary text-on-primary border-primary"
                                : "bg-surface-card text-on-surface border-outline hover:bg-surface-subtle"
                            }`}
                          >
                            {parity === "week_a" ? "Semana A" : "Semana B"}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="bg-surface border border-outline rounded-lg p-md flex items-center gap-md">
                    <span className="inline-flex items-center gap-xs px-md py-2 rounded-full bg-surface-card border border-outline text-on-surface-secondary font-label text-label-sm shrink-0">
                      Semana A
                      <ArrowLeftRight className="w-3.5 h-3.5 text-primary" strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <span className="font-body text-body-md text-on-surface-secondary">
                      Se a semana mostrada estiver errada, toque neste seletor na tela Hoje para
                      trocar.
                    </span>
                  </div>
                )}
              </>
            ) : null}

            {step === 2 ? (
              <div className="flex flex-col gap-sm">
                <ChoiceButton
                  icon={ScanLine}
                  title="Importar minha grade com IA"
                  body={
                    isSignedIn
                      ? "Foto ou PDF da grade + ChatGPT ou Gemini gratuito. Leva uns 2 minutos."
                      : "Foto ou PDF da grade + ChatGPT ou Gemini gratuito. Você cria uma conta gratuita para salvar."
                  }
                  primary
                  onClick={finishWith(onStartImport)}
                />
                <ChoiceButton
                  icon={PencilLine}
                  title="Montar manualmente"
                  body="Crie o período e cadastre as aulas uma a uma."
                  onClick={finishWith(onCreateSemester)}
                />
                <ChoiceButton
                  icon={FlaskConical}
                  title={hasOwnSchedule ? "Voltar ao app" : "Explorar a grade de exemplo"}
                  body={
                    hasOwnSchedule
                      ? "Continue de onde parou."
                      : "Veja o app com dados do P6 A. Dá para trocar pela sua grade depois."
                  }
                  onClick={finishWith()}
                />
                <p className="flex items-start gap-xs pt-xs font-body text-body-md text-on-surface-secondary">
                  <Bell
                    className="w-4 h-4 mt-[3px] shrink-0 text-primary"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>
                    Depois, ative os lembretes em Ajustes para receber o resumo do dia com provas e
                    revisões.
                  </span>
                </p>
              </div>
            ) : null}
          </m.div>
        </AnimatePresence>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-sm pt-sm border-t border-outline shrink-0">
        <button
          type="button"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          className="inline-flex items-center gap-xs px-md py-sm min-h-[40px] bg-surface-card text-on-surface border border-outline rounded-md font-label text-body-medium disabled:opacity-40 hover:bg-surface-subtle"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Anterior</span>
        </button>

        {!isLastStep ? (
          <button
            type="button"
            onClick={() => setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1))}
            className="inline-flex items-center gap-xs px-page-margin py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90"
          >
            <span>Próximo</span>
            <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        ) : null}
      </footer>
    </AdaptivePanel>
  );
}

interface ChoiceButtonProps {
  icon: typeof ScanLine;
  title: string;
  body: string;
  primary?: boolean;
  onClick: () => void;
}

function ChoiceButton({ icon: Icon, title, body, primary = false, onClick }: ChoiceButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left rounded-lg p-md flex items-center gap-md border transition-colors duration-120 ease-out active:scale-[0.99] motion-reduce:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        primary
          ? "bg-primary-container border-primary/25 hover:opacity-90"
          : "bg-surface-card border-outline hover:bg-surface-subtle"
      }`}
    >
      <div
        className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 ${
          primary ? "bg-primary text-on-primary" : "bg-primary-container text-primary"
        }`}
      >
        <Icon className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <div className="flex flex-col gap-0.5 min-w-0 flex-1">
        <span className="font-label text-label-md text-on-surface">{title}</span>
        <span className="font-body text-body-md text-on-surface-secondary">{body}</span>
      </div>
      <ChevronRight className="w-4 h-4 text-on-surface-secondary shrink-0" strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}
