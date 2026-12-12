import { FlaskConical, ScanLine } from "lucide-react";

interface DemoModeBannerProps {
  onStartImport: () => void;
  onCreateSemester: () => void;
}

/**
 * Shown while the selected period is the demo seed (P6 A), so the user never
 * mistakes the example schedule for their own.
 */
export function DemoModeBanner({ onStartImport, onCreateSemester }: DemoModeBannerProps) {
  return (
    <section
      aria-label="Aviso de grade de exemplo"
      className="bg-warning-container border border-outline rounded-lg px-page-margin py-md flex flex-col sm:flex-row sm:items-center justify-between gap-md"
    >
      <div className="flex items-start sm:items-center gap-md min-w-0">
        <div className="w-8 h-8 rounded-md bg-surface-card border border-outline flex items-center justify-center text-warning shrink-0">
          <FlaskConical className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <div className="flex flex-col gap-0.5 min-w-0">
          <h2 className="font-title text-title-md text-on-surface">Você está vendo uma grade de exemplo</h2>
          <p className="font-body text-body-md text-on-surface-secondary">
            Aulas, provas e notas são do modelo P6 A. Troque pela sua grade quando quiser.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-sm self-end sm:self-center shrink-0">
        <button
          type="button"
          onClick={onCreateSemester}
          className="inline-flex items-center px-md py-2 min-h-[40px] rounded-md bg-surface-card text-on-surface border border-outline font-label text-body-medium transition-colors duration-120 ease-out hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Montar manualmente
        </button>
        <button
          type="button"
          onClick={onStartImport}
          className="inline-flex items-center gap-xs px-md py-2 min-h-[40px] rounded-md bg-primary text-on-primary font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 active:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <ScanLine className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>Usar minha grade</span>
        </button>
      </div>
    </section>
  );
}
