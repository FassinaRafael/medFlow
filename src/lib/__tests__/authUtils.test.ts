import { describe, expect, it } from "vitest";
import {
  canSubmitAuthForm,
  isAlreadyRegisteredAuthError,
  isExistingAccountSignUpResponse,
  translateAuthError,
} from "../authUtils";

describe("authUtils", () => {
  it("detects Supabase obfuscated duplicate signup responses when identities array is empty", () => {
    expect(
      isExistingAccountSignUpResponse({
        user: { identities: [] },
        session: null,
      }),
    ).toBe(true);

    expect(
      isExistingAccountSignUpResponse({
        user: { identities: [{ id: "id-1" }] },
        session: null,
      }),
    ).toBe(false);

    expect(
      isExistingAccountSignUpResponse({
        user: { identities: [{ id: "id-1" }] },
        session: { access_token: "tok" },
      }),
    ).toBe(false);

    expect(isExistingAccountSignUpResponse(null)).toBe(false);
    expect(isExistingAccountSignUpResponse({ user: null, session: null })).toBe(false);
  });

  it("identifies and translates common Supabase auth errors to Portuguese", () => {
    expect(isAlreadyRegisteredAuthError("User already registered")).toBe(true);
    expect(isAlreadyRegisteredAuthError("Email already exists")).toBe(true);
    expect(isAlreadyRegisteredAuthError("Invalid login credentials")).toBe(false);

    expect(translateAuthError("User already registered")).toBe(
      "Este e-mail já está cadastrado. Tente entrar.",
    );
    expect(translateAuthError("Invalid login credentials")).toBe(
      "E-mail ou senha incorretos.",
    );
    expect(translateAuthError("Email not confirmed")).toBe(
      "Confirme seu e-mail pelo link enviado antes de entrar.",
    );
    expect(translateAuthError("Auth rate limit exceeded")).toBe(
      "Muitas tentativas em sequência. Aguarde um instante.",
    );
  });

  it("requires accepting the terms only to sign up", () => {
    expect(canSubmitAuthForm("login", false)).toBe(true);
    expect(canSubmitAuthForm("signup", false)).toBe(false);
    expect(canSubmitAuthForm("signup", true)).toBe(true);
  });
});
