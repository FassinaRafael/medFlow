import { describe, expect, it } from "vitest";
import {
  DEFAULT_DESKTOP_SECTION,
  SETTINGS_SECTIONS,
  summarizeSettingsSection,
  type SettingsSummaryInput,
} from "../settingsSections";

const base: SettingsSummaryInput = {
  email: "aluno@example.com",
  syncStatus: "synced",
  semesterCount: 2,
  locationCount: 3,
  pushEnabled: false,
  themePreference: "system",
};

describe("SETTINGS_SECTIONS", () => {
  it("lists the categories in display order", () => {
    expect(SETTINGS_SECTIONS.map((s) => s.id)).toEqual([
      "account",
      "schedule",
      "reminders",
      "appearance",
      "help",
      "data",
    ]);
    expect(DEFAULT_DESKTOP_SECTION).toBe("account");
  });
});

describe("summarizeSettingsSection", () => {
  it("describes the account and sync state", () => {
    expect(summarizeSettingsSection("account", { ...base, email: null })).toBe(
      "Modo local, sem conta",
    );
    expect(summarizeSettingsSection("account", base)).toBe("Sincronizado");
    expect(summarizeSettingsSection("account", { ...base, syncStatus: "idle" })).toBe(
      "Sincronizado",
    );
    expect(summarizeSettingsSection("account", { ...base, syncStatus: "syncing" })).toBe(
      "Sincronizando…",
    );
    expect(summarizeSettingsSection("account", { ...base, syncStatus: "error" })).toBe(
      "Erro ao sincronizar",
    );
  });

  it("counts periods and locations with pt-BR plurals", () => {
    expect(summarizeSettingsSection("schedule", base)).toBe("2 períodos · 3 locais");
    expect(
      summarizeSettingsSection("schedule", { ...base, semesterCount: 1, locationCount: 1 }),
    ).toBe("1 período · 1 local");
    expect(
      summarizeSettingsSection("schedule", { ...base, semesterCount: 0, locationCount: 0 }),
    ).toBe("Nenhum período cadastrado");
  });

  it("summarizes reminders, appearance, help and data", () => {
    expect(summarizeSettingsSection("reminders", base)).toBe("Notificações desativadas");
    expect(summarizeSettingsSection("reminders", { ...base, pushEnabled: true })).toBe(
      "Notificações ativas",
    );
    expect(summarizeSettingsSection("appearance", { ...base, themePreference: "light" })).toBe(
      "Claro",
    );
    expect(summarizeSettingsSection("appearance", { ...base, themePreference: "dark" })).toBe(
      "Escuro",
    );
    expect(summarizeSettingsSection("appearance", base)).toBe("Sistema");
    expect(summarizeSettingsSection("help", base)).toBe("Tour, termos e privacidade");
    expect(summarizeSettingsSection("data", base)).toBe("Backup e reset");
  });
});
