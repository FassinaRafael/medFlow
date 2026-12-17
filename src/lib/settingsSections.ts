import type { CloudSyncStatus } from "./cloudSync";
import type { ThemePreference } from "./theme";

/** Categories of the "Ajustes e Gestão" screen, in display order. */
export type SettingsSectionId =
  "account" | "schedule" | "reminders" | "appearance" | "help" | "data";

export const SETTINGS_SECTIONS: ReadonlyArray<{ id: SettingsSectionId; label: string }> = [
  { id: "account", label: "Conta e nuvem" },
  { id: "schedule", label: "Grade e locais" },
  { id: "reminders", label: "Lembretes" },
  { id: "appearance", label: "Aparência" },
  { id: "help", label: "Ajuda" },
  { id: "data", label: "Dados" },
];

/** Category shown in the detail pane on `lg` when none was picked. */
export const DEFAULT_DESKTOP_SECTION: SettingsSectionId = "account";

export function getSettingsSectionLabel(id: SettingsSectionId): string {
  return SETTINGS_SECTIONS.find((s) => s.id === id)?.label ?? "";
}

export interface SettingsSummaryInput {
  email: string | null;
  syncStatus: CloudSyncStatus;
  semesterCount: number;
  locationCount: number;
  pushEnabled: boolean;
  themePreference: ThemePreference;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

const THEME_LABELS: Record<ThemePreference, string> = {
  light: "Claro",
  dark: "Escuro",
  system: "Sistema",
};

/** Short pt-BR state shown under each category in the settings list. */
export function summarizeSettingsSection(
  id: SettingsSectionId,
  input: SettingsSummaryInput,
): string {
  switch (id) {
    case "account":
      if (!input.email) return "Modo local, sem conta";
      if (input.syncStatus === "syncing") return "Sincronizando…";
      if (input.syncStatus === "error") return "Erro ao sincronizar";
      return "Sincronizado";
    case "schedule":
      if (input.semesterCount === 0) return "Nenhum período cadastrado";
      return `${plural(input.semesterCount, "período", "períodos")} · ${plural(input.locationCount, "local", "locais")}`;
    case "reminders":
      return input.pushEnabled ? "Notificações ativas" : "Notificações desativadas";
    case "appearance":
      return THEME_LABELS[input.themePreference];
    case "help":
      return "Tour, termos e privacidade";
    case "data":
      return "Backup e reset";
  }
}
