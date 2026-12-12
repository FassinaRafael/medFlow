import { ShieldAlert } from "lucide-react";

interface PatientPrivacyHintProps {
  /** Referenced by the field's `aria-describedby`. */
  id: string;
  className?: string;
}

/** LGPD reminder shown next to free-text clinical fields. */
export function PatientPrivacyHint({ id, className = "" }: PatientPrivacyHintProps) {
  return (
    <p
      id={id}
      className={`flex items-start gap-xs font-label text-label-sm text-on-surface-secondary text-pretty ${className}`}
    >
      <ShieldAlert className="w-3.5 h-3.5 mt-px shrink-0 text-warning" strokeWidth={1.75} aria-hidden="true" />
      <span>Não registre nome, prontuário, leito ou outros dados que identifiquem o paciente (LGPD).</span>
    </p>
  );
}
