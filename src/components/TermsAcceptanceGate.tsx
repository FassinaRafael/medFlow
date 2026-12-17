import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, ScrollText } from "lucide-react";
import {
  LEGAL_DOCUMENTS,
  buildTermsAcceptanceMetadata,
  formatLegalVersion,
  type LegalDocumentId,
  type TermsAcceptanceStatus,
} from "../lib/legalDocuments";
import { supabase } from "../lib/supabaseClient";
import { LegalDocumentBody } from "./LegalDocumentModal";

interface TermsAcceptanceGateProps {
  status: Exclude<TermsAcceptanceStatus, "accepted">;
  /** Signs out with the same cleanup as the account screen (local data goes back to the demo seed). */
  onSignOut: () => Promise<void>;
  onNotify?: (message: string, tone?: "success" | "error") => void;
}

/**
 * Full-screen, non-dismissable prompt shown to a signed-in account whose
 * accepted terms version is missing or older than LEGAL_VERSION. Accepting
 * stores the version and date in the user metadata, like sign-up does; the
 * resulting USER_UPDATED auth event refreshes the user and hides the gate.
 */
export function TermsAcceptanceGate({ status, onSignOut, onNotify }: TermsAcceptanceGateProps) {
  const titleId = useId();
  const checkboxId = useId();
  const [accepted, setAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [docView, setDocView] = useState<LegalDocumentId | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    cardRef.current?.focus();
  }, [docView]);

  const handleAccept = async (): Promise<void> => {
    if (!supabase || !accepted) return;
    setSubmitting(true);
    setError(null);
    try {
      const { error: updateError } = await supabase.auth.updateUser({
        data: buildTermsAcceptanceMetadata(new Date()),
      });
      if (updateError) throw updateError;
      onNotify?.("Termos aceitos.");
    } catch {
      setError("Não foi possível salvar o aceite. Confira sua conexão e tente de novo.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async (): Promise<void> => {
    setSubmitting(true);
    try {
      await onSignOut();
    } finally {
      setSubmitting(false);
    }
  };

  const title = status === "outdated" ? "Os termos foram atualizados" : "Termos de uso e privacidade";
  const intro =
    status === "outdated"
      ? `Mudamos os Termos de uso e a Política de privacidade (versão de ${formatLegalVersion()}). Para continuar usando sua conta, leia e aceite a nova versão.`
      : `O MedFlow agora tem Termos de uso e Política de privacidade (versão de ${formatLegalVersion()}). Para continuar usando sua conta, leia e aceite os dois.`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[55] bg-surface/95 backdrop-blur-sm text-on-surface flex items-center justify-center p-page-margin"
    >
      <div
        ref={cardRef}
        tabIndex={-1}
        className="w-full max-w-[32rem] max-h-[calc(100dvh-2rem)] bg-surface-card border border-outline rounded-lg p-xl flex flex-col gap-md shadow-[0_8px_24px_rgba(15,23,42,0.12)] focus:outline-none"
      >
        {docView ? (
          <>
            <div className="flex items-center gap-sm shrink-0">
              <button
                type="button"
                onClick={() => setDocView(null)}
                aria-label="Voltar para o aceite"
                className="inline-flex items-center justify-center w-10 h-10 lg:w-9 lg:h-9 bg-surface-card text-on-surface-secondary border border-outline rounded-md shrink-0 transition-colors duration-120 ease-out hover:bg-surface-subtle hover:text-on-surface"
              >
                <ArrowLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <h1 id={titleId} className="font-title text-title-md text-on-surface">
                {LEGAL_DOCUMENTS[docView].title}
              </h1>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain -mx-1 px-1">
              <LegalDocumentBody documentId={docView} />
            </div>
            <button
              type="button"
              onClick={() => setDocView(null)}
              className="w-full inline-flex items-center justify-center px-page-margin py-sm border border-outline rounded-md font-label text-body-medium text-on-surface hover:bg-surface-subtle shrink-0"
            >
              Voltar
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center gap-sm text-primary">
              <ScrollText className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <h1 id={titleId} className="font-title text-title-md text-on-surface">
                {title}
              </h1>
            </div>
            <p className="font-body text-body-md text-on-surface-secondary text-pretty">{intro}</p>

            <div className="flex flex-col gap-xs">
              <button
                type="button"
                onClick={() => setDocView("terms")}
                className="text-left font-body text-body-md text-primary underline"
              >
                Ler os Termos de uso
              </button>
              <button
                type="button"
                onClick={() => setDocView("privacy")}
                className="text-left font-body text-body-md text-primary underline"
              >
                Ler a Política de privacidade
              </button>
            </div>

            <div className="flex items-start gap-sm">
              <input
                id={checkboxId}
                type="checkbox"
                checked={accepted}
                onChange={(e) => {
                  setAccepted(e.target.checked);
                  if (e.target.checked) setError(null);
                }}
                className="mt-[3px] w-4 h-4 shrink-0 accent-[var(--color-primary)]"
              />
              <label htmlFor={checkboxId} className="font-body text-body-md text-on-surface">
                Li e aceito os Termos de uso e a Política de privacidade.
              </label>
            </div>

            {error ? (
              <p role="alert" className="font-body text-body-md text-error">
                {error}
              </p>
            ) : null}

            <div className="flex flex-col gap-sm">
              <button
                type="button"
                onClick={() => void handleAccept()}
                disabled={submitting || !accepted}
                className="w-full inline-flex items-center justify-center px-page-margin py-sm bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
              >
                {submitting ? "Salvando..." : "Aceitar e continuar"}
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={submitting}
                className="w-full inline-flex items-center justify-center px-page-margin py-sm rounded-md font-label text-body-medium text-on-surface-secondary hover:text-on-surface disabled:opacity-45"
              >
                Sair da conta
              </button>
            </div>
            <p className="font-label text-label-sm text-on-surface-secondary text-pretty">
              Se sair, seus dados continuam guardados na conta, e o app volta aos dados de exemplo neste aparelho até você entrar de novo.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
