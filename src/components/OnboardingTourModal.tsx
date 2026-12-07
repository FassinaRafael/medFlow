import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  Cloud,
  Compass,
  ListChecks,
  Navigation,
  Stethoscope,
  X,
} from "lucide-react";
import { AdaptivePanel } from "./AdaptivePanel";

interface OnboardingTourModalProps {
  open: boolean;
  isSignedIn: boolean;
  onComplete: () => void;
  onOpenAuth: () => void;
}

const TOTAL_STEPS = 4;

export function OnboardingTourModal({
  open,
  isSignedIn,
  onComplete,
  onOpenAuth,
}: OnboardingTourModalProps) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (open) {
      setStep(0);
    }
  }, [open]);

  const handleNext = (): void => {
    if (step < TOTAL_STEPS - 1) {
      setStep((s) => s + 1);
    } else {
      onComplete();
    }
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
          <button
            type="button"
            onClick={onComplete}
            className="px-sm py-xs min-h-[40px] inline-flex items-center rounded-md font-label text-label-md text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface transition-colors duration-120 ease-out"
          >
            Pular
          </button>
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

      {/* Progress Indicator */}
      <div className="grid grid-cols-4 gap-xs shrink-0" aria-hidden="true">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className={`h-1 rounded-full transition-colors duration-120 ease-out ${
              idx <= step ? "bg-primary" : "bg-surface-subtle"
            }`}
          />
        ))}
      </div>

      {/* Step Content */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain -mx-1 px-1">
      {step === 0 ? (
        <div className="flex flex-col gap-md">
          <div className="flex items-center gap-xs text-primary">
            <CalendarCheck className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <h3 className="font-title text-title-md text-on-surface">
              Radar diário e código de cores
            </h3>
          </div>
          <p className="font-body text-body-md text-on-surface-secondary leading-relaxed">
            A aba <strong>Hoje</strong> mostra suas aulas do dia, janelas livres para estudo com
            timer de foco e o atalho da próxima prática externa.
          </p>

          <div className="flex flex-col gap-sm">
            <div className="bg-surface-card border border-outline rounded-lg overflow-hidden flex">
              <div className="w-[3px] shrink-0 bg-practice" aria-hidden="true" />
              <div className="p-md flex-1 flex items-center justify-between gap-sm">
                <div>
                  <span className="font-label text-label-sm text-on-practice-container">
                    Prática Externa
                  </span>
                  <p className="font-body text-body-medium text-on-surface tabular-nums">
                    07:00 – 11:00 • CME Aprígio
                  </p>
                </div>
                <span className="inline-flex items-center gap-xs text-primary font-label text-label-sm">
                  <Navigation className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Maps</span>
                </span>
              </div>
            </div>

            <div className="bg-surface-card border border-outline rounded-lg overflow-hidden flex">
              <div className="w-[3px] shrink-0 bg-theory" aria-hidden="true" />
              <div className="p-md flex-1 flex items-center justify-between gap-sm">
                <div>
                  <span className="font-label text-label-sm text-theory">Aula Teórica</span>
                  <p className="font-body text-body-medium text-on-surface tabular-nums">
                    13:30 – 15:30 • Sala de aula
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-study-window-container border border-dashed border-outline-dashed rounded-lg p-md flex items-center justify-between gap-sm">
              <span className="font-body text-body-md text-on-surface tabular-nums">
                11:00 – 13:30 • Janela livre (2h30)
              </span>
              <span className="font-label text-label-sm text-primary">Timer de foco</span>
            </div>
          </div>
        </div>
      ) : null}

      {step === 1 ? (
        <div className="flex flex-col gap-md">
          <div className="flex items-center gap-xs text-primary">
            <CalendarDays className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <h3 className="font-title text-title-md text-on-surface">
              Grade quinzenal e checklists
            </h3>
          </div>
          <p className="font-body text-body-md text-on-surface-secondary leading-relaxed">
            Alterne entre <strong>Semana A</strong> e <strong>Semana B</strong> na aba{" "}
            <strong>Grade</strong> para exibir apenas as práticas da sua semana. Toque em qualquer
            aula para abrir endereço, rota no Maps e o checklist pré-saída.
          </p>

          <div className="bg-surface border border-outline rounded-lg p-md flex flex-col gap-sm">
            <div className="grid grid-cols-2 p-xs bg-surface-subtle border border-outline rounded-md gap-xs">
              <div className="py-xs text-center rounded-sm bg-surface-card text-on-surface font-label text-label-sm shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                Semana A
              </div>
              <div className="py-xs text-center rounded-sm text-on-surface-secondary font-label text-label-sm">
                Semana B
              </div>
            </div>

            <div className="flex items-center justify-between pt-xs">
              <span className="inline-flex items-center gap-xs font-label text-label-md text-on-surface">
                <ListChecks className="w-4 h-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
                <span>Checklist antes de sair</span>
              </span>
              <span className="font-label text-label-sm text-primary tabular-nums">3/4</span>
            </div>
            <p className="font-body text-body-md text-on-surface-secondary">
              Jaleco branco, estetoscópio, carimbo e crachá salvos por local de prática. No iPad
              deitado, a grade aparece completa em 5 colunas.
            </p>
          </div>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="flex flex-col gap-md">
          <div className="flex items-center gap-xs text-primary">
            <BookOpen className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <h3 className="font-title text-title-md text-on-surface">
              Provas e revisão espaçada
            </h3>
          </div>
          <p className="font-body text-body-md text-on-surface-secondary leading-relaxed">
            Na aba <strong>Estudos</strong>, cadastre suas provas para acompanhar a contagem
            regressiva. Sempre que registrar um tema estudado, o app agenda automaticamente 3
            revisões:
          </p>

          <div className="grid grid-cols-4 gap-xs text-center tabular-nums">
            <div className="p-sm rounded-md bg-surface border border-outline">
              <p className="font-label text-label-sm text-on-surface">Hoje</p>
              <p className="font-label text-label-sm text-on-surface-secondary">Estudo</p>
            </div>
            <div className="p-sm rounded-md bg-warning-container border border-outline">
              <p className="font-label text-label-sm text-warning">D+1</p>
              <p className="font-label text-label-sm text-warning">Amanhã</p>
            </div>
            <div className="p-sm rounded-md bg-warning-container border border-outline">
              <p className="font-label text-label-sm text-warning">D+7</p>
              <p className="font-label text-label-sm text-warning">7 dias</p>
            </div>
            <div className="p-sm rounded-md bg-warning-container border border-outline">
              <p className="font-label text-label-sm text-warning">D+15</p>
              <p className="font-label text-label-sm text-warning">15 dias</p>
            </div>
          </div>

          <div className="bg-warning-container border border-outline rounded-lg p-md flex items-center gap-sm">
            <BellRing className="w-4 h-4 text-warning shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <p className="font-body text-body-md text-on-surface">
              Os lembretes do dia aparecem em <strong>Para Revisar Hoje</strong> e na aba{" "}
              <strong>Hoje</strong>.
            </p>
          </div>
        </div>
      ) : null}

      {step === 3 ? (
        <div className="flex flex-col gap-md">
          <div className="flex items-center gap-xs text-primary">
            <Stethoscope className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <h3 className="font-title text-title-md text-on-surface">
              Caderno clínico e nuvem
            </h3>
          </div>
          <p className="font-body text-body-md text-on-surface-secondary leading-relaxed">
            Use a aba <strong>Prática</strong> para registrar condutas e casos da UPA, UBS ou CME
            com a tag <strong>#pesquisar</strong>. Mesmo na virada de semestre (em Ajustes), suas
            anotações antigas continuam pesquisáveis.
          </p>

          <div className="bg-surface border border-outline rounded-lg p-md flex flex-col gap-sm">
            <div className="flex items-center gap-sm">
              <Cloud className="w-4 h-4 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="font-body text-body-medium text-on-surface">
                {isSignedIn
                  ? "Sua conta já está conectada e sincronizada na nuvem."
                  : "Sincronize entre celular e iPad quando quiser"}
              </span>
            </div>
            <p className="font-body text-body-md text-on-surface-secondary">
              {isSignedIn
                ? "Tudo o que você editar aqui aparece nos seus outros aparelhos."
                : "Você pode explorar o app agora com o exemplo P6A. Ao entrar com e-mail e senha, sua conta começa limpa e sincronizada na nuvem."}
            </p>
            {!isSignedIn ? (
              <button
                type="button"
                onClick={() => {
                  onComplete();
                  onOpenAuth();
                }}
                className="self-start inline-flex items-center px-md py-sm min-h-[40px] bg-primary-container text-primary rounded-md font-label text-label-md hover:opacity-85"
              >
                Entrar ou criar conta agora
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      </div>

      {/* Footer Navigation */}
      <footer className="flex items-center justify-between gap-sm pt-sm border-t border-outline shrink-0">
        <button
          type="button"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          className="inline-flex items-center gap-xs px-md py-sm min-h-[40px] bg-surface-card text-on-surface border border-outline rounded-md font-label text-body-medium disabled:opacity-40 hover:bg-surface-subtle"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Anterior</span>
        </button>

        <button
          type="button"
          onClick={handleNext}
          className="inline-flex items-center gap-xs px-page-margin py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90"
        >
          <span>{step === TOTAL_STEPS - 1 ? "Começar a usar" : "Próximo"}</span>
          {step < TOTAL_STEPS - 1 ? (
            <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          ) : null}
        </button>
      </footer>
    </AdaptivePanel>
  );
}
