import { useState } from "react";
import { formatErrorMessage } from "../../lib/errorUtils";

export type SettingsNotify = (message: string, kind?: "success" | "error") => void;

/** Runs one async settings action at a time and reports the outcome as a toast. */
export function useSettingsAction<K extends string>(onNotify: SettingsNotify) {
  const [busy, setBusy] = useState<K | null>(null);

  const run = async (kind: K, task: () => Promise<void>, successMessage: string): Promise<void> => {
    setBusy(kind);
    try {
      await task();
      onNotify(successMessage, "success");
    } catch (err) {
      onNotify(formatErrorMessage(err, "Erro ao executar ação."), "error");
    } finally {
      setBusy(null);
    }
  };

  return { busy, run };
}
