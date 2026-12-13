import { Plus, ScanLine } from "lucide-react";

interface GradeEmptyStateProps {
  onStartImport?: () => void;
  onCreateSemester?: () => void;
}

/** Shown when there is no academic period to draw the grade for. */
export function GradeEmptyState({ onStartImport, onCreateSemester }: GradeEmptyStateProps) {
  return (
    <section
      aria-label="Nenhum período cadastrado"
      className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-page-margin lg:p-xl flex flex-col gap-md"
    >
      <div className="flex flex-col gap-xs">
        <h2 className="font-title text-title-md text-on-surface">Nenhum período cadastrado para exibir a grade</h2>
        <p className="font-body text-body-md text-on-surface-secondary max-w-[560px]">
          Crie um período acadêmico manualmente ou importe sua grade horária para começar a organizar suas aulas e
          checklists.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-sm">
        {onStartImport ? (
          <button
            type="button"
            onClick={onStartImport}
            className="inline-flex items-center gap-xs px-md py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90"
          >
            <ScanLine className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Importar grade</span>
          </button>
        ) : null}
        {onCreateSemester ? (
          <button
            type="button"
            onClick={onCreateSemester}
            className="inline-flex items-center gap-xs px-md py-sm min-h-[40px] bg-surface-card text-on-surface border border-outline rounded-md font-label text-body-medium hover:bg-surface-subtle"
          >
            <Plus className="w-4 h-4 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
            <span>Criar período</span>
          </button>
        ) : null}
      </div>
    </section>
  );
}
