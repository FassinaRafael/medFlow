import { useEffect, useState } from "react";
import { PlayCircle, Video, X } from "lucide-react";
import { AdaptivePanel } from "./AdaptivePanel";

interface ImportVideoGuideModalProps {
  open: boolean;
  onClose: (dontShowAgain: boolean) => void;
  videoSrc?: string;
  posterSrc?: string;
}

export function ImportVideoGuideModal({
  open,
  onClose,
  videoSrc = "/videos/import-tutorial.mp4",
  posterSrc = "/videos/import-tutorial-poster.jpg",
}: ImportVideoGuideModalProps) {
  const [dontShowAgain, setDontShowAgain] = useState(true);
  const [videoUnavailable, setVideoUnavailable] = useState(false);

  useEffect(() => {
    if (open) {
      setDontShowAgain(true);
      setVideoUnavailable(false);
    }
  }, [open, videoSrc]);

  return (
    <AdaptivePanel
      open={open}
      onClose={() => onClose(dontShowAgain)}
      labelledBy="import-video-guide-title"
      variant="dialog"
      dialogMaxWidthClass="lg:max-w-[780px]"
      contentClassName="gap-md"
    >
      <header className="flex items-start justify-between gap-sm shrink-0">
        <div className="flex items-center gap-sm min-w-0">
          <div className="w-9 h-9 rounded-md bg-primary-container text-primary flex items-center justify-center shrink-0">
            <PlayCircle className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="flex flex-col min-w-0">
            <h2 id="import-video-guide-title" className="font-title text-title-md text-on-surface">
              Como importar sua grade
            </h2>
            <p className="font-label text-label-sm text-on-surface-secondary">
              Passo a passo rápido para usar o ChatGPT ou Gemini
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onClose(dontShowAgain)}
          aria-label="Fechar guia em vídeo"
          className="inline-flex items-center justify-center w-10 h-10 lg:w-8 lg:h-8 shrink-0 bg-surface-card text-on-surface-secondary border border-outline rounded-md hover:bg-surface-subtle hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        {!videoUnavailable ? (
          <video
            key={videoSrc}
            src={videoSrc}
            poster={posterSrc}
            autoPlay
            muted
            loop
            controls
            playsInline
            preload="metadata"
            onError={() => setVideoUnavailable(true)}
            className="w-full max-h-[60vh] rounded-lg bg-surface border border-outline object-contain"
          />
        ) : (
          <div className="bg-surface border border-dashed border-outline-dashed rounded-lg p-page-margin flex flex-col gap-sm">
            <div className="flex items-center gap-xs text-primary">
              <Video className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <h3 className="font-title text-title-md text-on-surface">
                Vídeo demonstrativo em breve
              </h3>
            </div>
            <p className="font-body text-body-md text-on-surface-secondary">
              Enquanto o vídeo não é carregado, o processo leva menos de 2 minutos em 3 passos:
            </p>
            <ol className="flex flex-col gap-xs font-body text-body-md text-on-surface">
              <li>
                <strong>1.</strong> Informe seu subgrupo e toque em{" "}
                <strong>Copiar comando pronto</strong>.
              </li>
              <li>
                <strong>2.</strong> Envie o print, foto ou PDF da grade junto com esse comando no{" "}
                <strong>ChatGPT</strong> ou <strong>Gemini</strong>.
              </li>
              <li>
                <strong>3.</strong> Cole a resposta aqui e confirme suas aulas na revisão.
              </li>
            </ol>
          </div>
        )}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-sm pt-sm border-t border-outline shrink-0">
        <label className="inline-flex items-center gap-xs cursor-pointer min-h-[36px]">
          <input
            type="checkbox"
            checked={dontShowAgain}
            onChange={(e) => setDontShowAgain(e.target.checked)}
            className="w-4 h-4 rounded-sm border-outline-dashed text-primary focus:ring-primary"
          />
          <span className="font-label text-label-md text-on-surface-secondary">
            Não abrir automaticamente na próxima vez
          </span>
        </label>

        <button
          type="button"
          onClick={() => onClose(dontShowAgain)}
          className="ml-auto inline-flex items-center justify-center px-page-margin py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90"
        >
          Entendi, começar
        </button>
      </footer>
    </AdaptivePanel>
  );
}
