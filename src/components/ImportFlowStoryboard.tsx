import { CheckCircle2, ClipboardPaste, Copy, FileText, Sparkles } from "lucide-react";

interface ImportFlowStoryboardProps {
  subgroupLabel?: string;
  compact?: boolean;
}

export function ImportFlowStoryboard({
  subgroupLabel = "Subgrupo 3",
  compact = false,
}: ImportFlowStoryboardProps) {
  const padClass = compact ? "p-sm" : "p-md";
  const textSizeClass = compact ? "text-[11px] leading-[15px]" : "text-label-sm";

  return (
    <div
      aria-label="Resumo visual de como importar sua grade em 3 passos"
      className="grid grid-cols-1 sm:grid-cols-3 gap-sm"
    >
      {/* Passo 1 */}
      <div
        className={`bg-surface border border-outline rounded-lg ${padClass} flex flex-col justify-between gap-xs`}
      >
        <div className="flex items-center justify-between gap-xs">
          <span className="font-label text-label-sm text-primary uppercase tracking-wider">
            1 · Copiar comando
          </span>
          <Copy className="w-3.5 h-3.5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <div className="bg-surface-card border border-outline rounded-md p-xs flex items-center justify-between gap-xs">
          <span className={`font-label ${textSizeClass} text-on-surface-secondary truncate`}>
            {subgroupLabel}
          </span>
          <span className="shrink-0 px-xs py-[2px] rounded bg-primary text-on-primary font-label text-[10px] leading-[14px]">
            Copiar
          </span>
        </div>
        <p className={`font-body ${textSizeClass} text-on-surface-secondary`}>
          O comando já sai ajustado para o seu grupo.
        </p>
      </div>

      {/* Passo 2 */}
      <div
        className={`bg-surface border border-outline rounded-lg ${padClass} flex flex-col justify-between gap-xs`}
      >
        <div className="flex items-center justify-between gap-xs">
          <span className="font-label text-label-sm text-primary uppercase tracking-wider">
            2 · Enviar na IA
          </span>
          <Sparkles className="w-3.5 h-3.5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <div className="bg-surface-card border border-outline rounded-md p-xs flex items-center gap-xs">
          <span className="inline-flex items-center gap-1 px-xs py-[2px] rounded bg-primary-container text-primary font-label text-[10px] leading-[14px] shrink-0">
            <FileText className="w-2.5 h-2.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>grade.pdf</span>
          </span>
          <span className={`font-label ${textSizeClass} text-on-surface-secondary truncate`}>
            ChatGPT / Gemini
          </span>
        </div>
        <p className={`font-body ${textSizeClass} text-on-surface-secondary`}>
          Anexe a foto/PDF, cole o comando e envie.
        </p>
      </div>

      {/* Passo 3 */}
      <div
        className={`bg-surface border border-outline rounded-lg ${padClass} flex flex-col justify-between gap-xs`}
      >
        <div className="flex items-center justify-between gap-xs">
          <span className="font-label text-label-sm text-primary uppercase tracking-wider">
            3 · Colar e revisar
          </span>
          <ClipboardPaste
            className="w-3.5 h-3.5 text-primary shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </div>
        <div className="bg-practice-container/70 border border-practice/25 rounded-md p-xs flex items-center justify-between gap-xs">
          <span className={`font-label ${textSizeClass} text-on-practice-container truncate tabular-nums`}>
            SEG 07:00 · Cirurgia
          </span>
          <CheckCircle2
            className="w-3.5 h-3.5 text-on-practice-container shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </div>
        <p className={`font-body ${textSizeClass} text-on-surface-secondary`}>
          Cole a resposta e confirme sua grade pronta.
        </p>
      </div>
    </div>
  );
}
