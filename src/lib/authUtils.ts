export function isAlreadyRegisteredAuthError(message: string): boolean {
  const lower = message.toLowerCase();
  return lower.includes("user already registered") || lower.includes("already exists");
}

export function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "E-mail ou senha incorretos.";
  }
  if (isAlreadyRegisteredAuthError(message)) {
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

export function isExistingAccountSignUpResponse(
  data:
    | {
        user?: { identities?: unknown[] | null } | null;
        session?: unknown | null;
      }
    | null
    | undefined,
): boolean {
  if (!data || data.session) return false;
  if (!data.user || !Array.isArray(data.user.identities)) return false;
  return data.user.identities.length === 0;
}

/** Sign-up requires accepting the terms of use and privacy policy; login doesn't. */
export function canSubmitAuthForm(mode: "login" | "signup", acceptedTerms: boolean): boolean {
  return mode === "login" || acceptedTerms;
}
