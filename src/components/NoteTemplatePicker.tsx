import { FileText } from "lucide-react";
import { NOTE_TEMPLATES, type NoteTemplate } from "../lib/noteTemplates";

interface NoteTemplatePickerProps {
  onPick: (template: NoteTemplate) => void;
  disabled?: boolean;
  className?: string;
}

/** Focuses the field and puts the caret at `caret` once React has rendered the new value. */
export function focusTextareaAt(textarea: HTMLTextAreaElement | null, caret: number): void {
  window.requestAnimationFrame(() => {
    if (!textarea) return;
    textarea.focus();
    textarea.setSelectionRange(caret, caret);
  });
}

/** Row of chips that insert a clinical note structure into the content field. */
export function NoteTemplatePicker({ onPick, disabled = false, className = "" }: NoteTemplatePickerProps) {
  return (
    <div role="group" aria-label="Inserir modelo de anotação" className={`flex flex-wrap items-center gap-xs ${className}`}>
      <span className="inline-flex items-center gap-xxs font-label text-label-sm text-on-surface-secondary">
        <FileText className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        Modelo:
      </span>
      {NOTE_TEMPLATES.map((template) => (
        <button
          key={template.id}
          type="button"
          disabled={disabled}
          onClick={() => onPick(template)}
          className="min-h-[40px] lg:min-h-[30px] px-sm rounded-full bg-surface-card border border-outline font-label text-label-sm text-on-surface-secondary transition-colors duration-120 ease-out hover:bg-surface-subtle hover:text-on-surface disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {template.label}
        </button>
      ))}
    </div>
  );
}
