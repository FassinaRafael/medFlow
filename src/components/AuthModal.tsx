import { useEffect, useState, type FormEvent } from "react";
import { disablePushOnDevice } from "../lib/pushSubscription";
import type { User } from "@supabase/supabase-js";
import { AlertCircle, ArrowLeft, CheckCircle2, Cloud, LogOut, RefreshCw } from "lucide-react";
import {
  canSubmitAuthForm,
  isAlreadyRegisteredAuthError,
  isExistingAccountSignUpResponse,
  translateAuthError,
} from "../lib/authUtils";
import type { CloudSyncState } from "../lib/cloudSync";
import {
  LEGAL_DOCUMENTS,
  buildTermsAcceptanceMetadata,
  type LegalDocumentId,
} from "../lib/legalDocuments";
import { isSupabaseConfigured, supabase } from "../lib/supabaseClient";
import { LegalDocumentBody } from "./LegalDocumentModal";
import { ModalSheet } from "./ModalSheet";
import { PasswordInput } from "./PasswordInput";

import { SlidingPill } from "./MotionPrimitives";
interface AuthModalProps {
  open: boolean;
  user: User | null;
  syncState: CloudSyncState;
  initialMode?: "login" | "signup";
  reason?: "default" | "import";
  onClose: (authenticated?: boolean) => void;
  onSyncNow: () => Promise<void>;
  onSignedOut: () => Promise<void>;
  onNotify?: (message: string, kind?: "success" | "error") => void;
}

export function AuthModal({
  open,
  user,
  syncState,
  initialMode = "login",
  reason = "default",
  onClose,
  onSyncNow,
  onSignedOut,
  onNotify,
}: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [legalView, setLegalView] = useState<LegalDocumentId | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError(null);
      setNotice(null);
      setAcceptedTerms(false);
      setLegalView(null);
    }
  }, [open, initialMode]);

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!supabase) return;
    setError(null);
    setNotice(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || password.length < 6) {
      setError("Informe um e-mail válido e senha com ao menos 6 caracteres.");
      return;
    }
    if (!canSubmitAuthForm(mode, acceptedTerms)) {
      setError("Para criar a conta, aceite os Termos de uso e a Política de privacidade.");
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "login") {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (signInErr) throw signInErr;
        onNotify?.("Sessão iniciada. Sincronizando dados...");
        onClose(true);
      } else {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { data: buildTermsAcceptanceMetadata(new Date()) },
        });
        if (signUpErr) throw signUpErr;
        if (isExistingAccountSignUpResponse(data)) {
          setError("Este e-mail já possui uma conta cadastrada. Entre com sua senha abaixo.");
          setMode("login");
          onNotify?.("Este e-mail já possui uma conta cadastrada.", "error");
          return;
        }
        if (data.session) {
          onNotify?.("Conta criada e autenticada.");
          onClose(true);
        } else {
          setNotice(
            "Conta criada. Verifique sua caixa de entrada para confirmar o e-mail e depois entre no app.",
          );
          onNotify?.("Conta criada. Verifique seu e-mail para confirmar.");
          setMode("login");
        }
      }
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : "Erro ao autenticar.";
      if (isAlreadyRegisteredAuthError(rawMsg)) {
        setMode("login");
      }
      setError(translateAuthError(rawMsg));
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async (): Promise<void> => {
    if (!supabase) return;
    setSubmitting(true);
    try {
      // Drop this device's push subscription while the session can still delete it.
      await disablePushOnDevice();
      await supabase.auth.signOut();
      await onSignedOut();
      onNotify?.("Você saiu da conta.");
      onClose(false);
    } finally {
      setSubmitting(false);
    }
  };

  const isImportGate = reason === "import" && !user;
  const showingLegal = legalView !== null && !user;
  const modalTitle = showingLegal && legalView
    ? LEGAL_DOCUMENTS[legalView].title
    : user
    ? "Conta e Sincronização"
    : isImportGate
      ? mode === "signup"
        ? "Criar conta"
        : "Entrar"
      : "Sincronizar na nuvem";
  const modalSubtitle = showingLegal
    ? undefined
    : user
    ? "Seus dados ficam salvos no aparelho e sincronizados entre celular e iPad"
    : isImportGate
      ? "Salve sua grade na nuvem para não perder nada."
      : "Entre para sincronizar sua grade, checklists, revisões e caderno entre aparelhos";

  return (
    <ModalSheet
      open={open}
      onClose={() => onClose(false)}
      title={modalTitle}
      subtitle={modalSubtitle}
    >
      {!isSupabaseConfigured ? (
        <div className="p-md rounded-lg bg-warning-container border border-outline text-warning font-body text-body-md">
          Sincronização na nuvem indisponível nesta compilação (variáveis Supabase não configuradas).
        </div>
      ) : user ? (
        <div className="flex flex-col gap-md">
          <div className="bg-surface border border-outline rounded-lg p-md flex flex-col gap-sm">
            <div className="flex items-center gap-sm">
              <div className="w-9 h-9 rounded-md bg-primary-container text-primary flex items-center justify-center shrink-0">
                <Cloud className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="font-label text-label-sm text-on-surface-secondary">Conectado como</p>
                <p className="font-body text-body-medium text-on-surface truncate">{user.email}</p>
              </div>
            </div>

            <div className="pt-sm border-t border-outline flex items-center justify-between gap-sm">
              <span className="font-label text-label-sm text-on-surface-secondary">Status</span>
              {syncState.status === "syncing" ? (
                <span className="inline-flex items-center gap-xs font-label text-label-sm text-primary">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  <span>Sincronizando...</span>
                </span>
              ) : syncState.status === "error" ? (
                <span className="inline-flex items-center gap-xs font-label text-label-sm text-error">
                  <AlertCircle className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Erro de sincronização</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-xs font-label text-label-sm text-on-practice-container">
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Sincronizado na nuvem</span>
                </span>
              )}
            </div>

            {syncState.errorMessage ? (
              <p role="alert" className="font-body text-body-md text-error">
                {syncState.errorMessage}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-sm">
            <button
              type="button"
              disabled={submitting || syncState.status === "syncing"}
              onClick={() => void onSyncNow()}
              className="w-full inline-flex items-center justify-center gap-xs px-page-margin py-sm bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
            >
              <RefreshCw className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Sincronizar agora</span>
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleLogout()}
              className="w-full inline-flex items-center justify-center gap-xs px-page-margin py-sm bg-surface-card text-on-surface-secondary border border-outline rounded-md font-label text-body-medium hover:bg-error-container hover:text-error"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Sair da conta</span>
            </button>
          </div>
        </div>
      ) : legalView ? (
        <div className="flex flex-col gap-md">
          <button
            type="button"
            onClick={() => setLegalView(null)}
            className="self-start inline-flex items-center gap-xs font-label text-body-medium text-primary hover:opacity-80"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{mode === "signup" ? "Voltar ao cadastro" : "Voltar"}</span>
          </button>
          <LegalDocumentBody documentId={legalView} />
        </div>
      ) : (
        <div className="flex flex-col gap-md">
          <div
            role="tablist"
            aria-label="Modo de autenticação"
            className="grid grid-cols-2 p-xs bg-surface-subtle border border-outline rounded-md gap-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`relative isolate py-xs px-md rounded-sm font-label text-body-medium transition-colors duration-120 ease-out ${
                mode === "login"
                  ? "text-on-surface"
                  : "text-on-surface-secondary hover:text-on-surface"
              }`}
            >
              {mode === "login" ? (
                <SlidingPill layoutId="auth-seg-1" className="inset-0 -z-10 rounded-sm bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]" />
              ) : null}
              Entrar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signup"}
              onClick={() => {
                setMode("signup");
                setError(null);
              }}
              className={`relative isolate py-xs px-md rounded-sm font-label text-body-medium transition-colors duration-120 ease-out ${
                mode === "signup"
                  ? "text-on-surface"
                  : "text-on-surface-secondary hover:text-on-surface"
              }`}
            >
              {mode === "signup" ? (
                <SlidingPill layoutId="auth-seg-1" className="inset-0 -z-10 rounded-sm bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]" />
              ) : null}
              Criar conta
            </button>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-md">
            {error ? (
              <p role="alert" className="px-md py-sm rounded-md bg-error-container text-error font-body text-body-md">
                {error}
              </p>
            ) : null}

            {notice ? (
              <p role="status" className="px-md py-sm rounded-md bg-practice-container text-on-practice-container font-body text-body-md">
                {notice}
              </p>
            ) : null}

            <div className="flex flex-col gap-xs">
              <label htmlFor="auth-email" className="font-label text-label-md text-on-surface">
                E-mail
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@exemplo.com"
                className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-xs">
              <label htmlFor="auth-password" className="font-label text-label-md text-on-surface">
                Senha
              </label>
              <PasswordInput
                id="auth-password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
              />
            </div>

            <p className="font-body text-body-md text-on-surface-secondary">
              {mode === "signup"
                ? isImportGate
                  ? "Sua conta começa limpa, pronta para receber sua grade."
                  : "Os dados demo são limpos para começar com sua própria grade."
                : "Seus dados salvos na nuvem serão carregados neste aparelho."}
            </p>

            {mode === "signup" ? (
              <div className="flex items-start gap-sm">
                <input
                  id="auth-accept-terms"
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => {
                    setAcceptedTerms(e.target.checked);
                    if (e.target.checked) setError(null);
                  }}
                  className="mt-[3px] w-4 h-4 shrink-0 accent-[var(--color-primary)]"
                />
                <label htmlFor="auth-accept-terms" className="font-body text-body-md text-on-surface">
                  Li e aceito os{" "}
                  <button type="button" onClick={() => setLegalView("terms")} className="text-primary underline">
                    Termos de uso
                  </button>{" "}
                  e a{" "}
                  <button type="button" onClick={() => setLegalView("privacy")} className="text-primary underline">
                    Política de privacidade
                  </button>
                  .
                </label>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting || !canSubmitAuthForm(mode, acceptedTerms)}
              className="w-full inline-flex items-center justify-center px-page-margin py-sm bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
            >
              {submitting
                ? "Autenticando..."
                : isImportGate
                  ? mode === "login"
                    ? "Entrar e importar"
                    : "Criar conta e importar"
                  : mode === "login"
                    ? "Entrar e sincronizar"
                    : "Criar conta e sincronizar"}
            </button>

            {mode === "login" ? (
              <p className="font-label text-label-sm text-on-surface-secondary text-center">
                <button type="button" onClick={() => setLegalView("terms")} className="underline hover:text-on-surface">
                  Termos de uso
                </button>
                {" · "}
                <button type="button" onClick={() => setLegalView("privacy")} className="underline hover:text-on-surface">
                  Política de privacidade
                </button>
              </p>
            ) : null}
          </form>
        </div>
      )}
    </ModalSheet>
  );
}
