import { ZodError } from "zod";

/**
 * Extracts a user-friendly Portuguese error message from Zod, JSON syntax, or standard errors.
 */
export function formatErrorMessage(error: unknown, fallback = "Ocorreu um erro inesperado."): string {
  if (error instanceof ZodError) {
    return error.issues[0]?.message ?? fallback;
  }

  if (error instanceof SyntaxError) {
    return "Formato JSON inválido. Verifique aspas, vírgulas e colchetes.";
  }

  if (error instanceof Error) {
    const maybeIssues = (error as Error & { issues?: Array<{ message?: string }> }).issues;
    if (error.name === "ZodError" && Array.isArray(maybeIssues) && maybeIssues[0]?.message) {
      return maybeIssues[0].message;
    }
    if (error.message.trim().length > 0) {
      return error.message;
    }
  }

  return fallback;
}
