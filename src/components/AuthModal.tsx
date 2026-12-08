import { useEffect, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { AlertCircle, CheckCircle2, Cloud, LogOut, RefreshCw } from "lucide-react";
import type { CloudSyncState } from "../lib/cloudSync";
import { isSupabaseConfigured, supabase } from "../lib/supabaseClient";
import { ModalSheet } from "./ModalSheet";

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

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "E-mail ou senha incorretos.";
  }
  if (lower.includes("user already registered")) {
    return "Este e-mail já está cadastrado. Tente entrar.";
  }
  if (lower.includes("email not confirmed")) {
    return "Confirme seu e-mail pelo link enviado antes de entrar.";
  }
  if (lower.includes("at least 6 characters")) {
    return "A senha deve ter pelo menos 6 caracteres.";
  }
  if (lower.includes("rate limit")) {
    return "Muitas tentativas em sequência. Aguarde um instante.";
  }
  return message;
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

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError(null);
      setNotice(null);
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
        });
        if (signUpErr) throw signUpErr;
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
      setError(
        translateAuthError(err instanceof Error ? err.message : "Erro ao autenticar."),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async (): Promise<void> => {
    if (!supabase) return;
    setSubmitting(true);
    try {
      await supabase.auth.signOut();
      await onSignedOut();
      onNotify?.("Você saiu da conta.");
      onClose(false);
    } finally {
      setSubmitting(false);
    }
  };

  const isImportGate = reason === "import" && !user;
  const modalTitle = user
    ? "Conta e Sincronização"
    : isImportGate
      ? mode === "signup"
        ? "Crie sua conta para importar"
        : "Entre para importar sua grade"
      : "Sincronizar na nuvem";
  const modalSubtitle = user
    ? "Seus dados ficam salvos no aparelho e sincronizados entre celular e iPad"
    : isImportGate
      ? "Salve sua grade com segurança na nuvem — sem risco de perder o trabalho feito no modo demonstração."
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
      ) : (
        <div className="flex flex-col gap-md">
          {isImportGate ? (
            <div className="bg-primary-container border border-primary/25 rounded-lg p-sm font-body text-body-md text-on-primary-container">
              Você está no modo demonstração (<strong>P6A</strong>). Crie sua conta gratuita ou
              entre para abrir o importador direto na sua conta limpa.
            </div>
          ) : null}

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
              className={`py-xs px-md rounded-sm font-label text-body-medium transition-colors duration-120 ease-out ${
                mode === "login"
                  ? "bg-surface-card text-on-surface shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                  : "text-on-surface-secondary hover:text-on-surface"
              }`}
            >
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
              className={`py-xs px-md rounded-sm font-label text-body-medium transition-colors duration-120 ease-out ${
                mode === "signup"
                  ? "bg-surface-card text-on-surface shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                  : "text-on-surface-secondary hover:text-on-surface"
              }`}
            >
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
              <input
                id="auth-password"
                type="password"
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
                ? "Ao criar sua conta, os dados de demonstração são limpos automaticamente para você começar com a sua própria grade."
                : "Ao entrar, seus dados salvos na nuvem serão carregados neste aparelho. Contas novas começam limpas."}
            </p>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center px-page-margin py-sm bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
            >
              {submitting
                ? "Autenticando..."
                : isImportGate
                  ? mode === "login"
                    ? "Entrar e abrir importador"
                    : "Criar conta e abrir importador"
                  : mode === "login"
                    ? "Entrar e sincronizar"
                    : "Criar conta e sincronizar"}
            </button>
          </form>
        </div>
      )}
    </ModalSheet>
  );
}
