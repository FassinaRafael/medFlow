import { NotebookPen } from "lucide-react";

interface PracticeDebriefPromptProps {
  subjectName?: string;
  locationName?: string;
  onStart: () => void;
  onDismiss: () => void;
}

/** Invite to register today's practice once it ended (Today screen). */
export function PracticeDebriefPrompt({
  subjectName,
  locationName,
  onStart,
  onDismiss,
}: PracticeDebriefPromptProps) {
  const place = [subjectName, locationName].filter(Boolean).join(" · ");
  return (
    <section
      aria-label="Registrar a prática de hoje"
      className="bg-practice-container/60 border border-practice/30 rounded-lg p-page-margin lg:p-md flex flex-col gap-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-sm min-w-0">
        <NotebookPen className="w-5 h-5 mt-0.5 shrink-0 text-on-practice-container" strokeWidth={1.75} aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-title text-title-md text-on-surface">Como foi a prática?</p>
          <p className="font-body text-body-md text-on-surface-secondary">
            {place ? `${place}. ` : ""}Registre em 2 minutos o que viu, fez e quer pesquisar.
          </p>
        </div>
      </div>
      <div className="flex items-center gap-sm shrink-0">
        <button
          type="button"
          onClick={onDismiss}
          className="px-sm py-sm min-h-[40px] font-label text-label-md text-on-surface-secondary hover:text-on-surface"
        >
          Agora não
        </button>
        <button
          type="button"
          onClick={onStart}
          className="inline-flex items-center gap-xs px-md py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Registrar
        </button>
      </div>
    </section>
  );
}
