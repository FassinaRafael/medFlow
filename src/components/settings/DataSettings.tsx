import { useState } from "react";
import { Trash2 } from "lucide-react";
import type { LocalSnapshot } from "../../lib/cloudSync";
import { BackupSettingsSection } from "../BackupSettingsSection";
import { FOCUS_RING, SettingsGroup } from "./SettingsPrimitives";
import { useSettingsAction, type SettingsNotify } from "./useSettingsAction";

interface DataSettingsProps {
  isSignedIn: boolean;
  onExportBackup?: () => Promise<void>;
  onRestoreBackup?: (snapshot: LocalSnapshot) => Promise<void>;
  onClearAllData: () => Promise<void>;
  onNotify: SettingsNotify;
}

export function DataSettings({
  isSignedIn,
  onExportBackup,
  onRestoreBackup,
  onClearAllData,
  onNotify,
}: DataSettingsProps) {
  const { busy, run } = useSettingsAction<"clear">(onNotify);
  // Local state: leaving this page unmounts it, which cancels a pending confirmation.
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  return (
    <div className="flex flex-col gap-xl">
      {onExportBackup && onRestoreBackup ? (
        <BackupSettingsSection
          isSignedIn={isSignedIn}
          onExportBackup={onExportBackup}
          onRestoreBackup={onRestoreBackup}
          onNotify={onNotify}
        />
      ) : null}

      <SettingsGroup title="Zona de perigo" tone="danger">
        <div className="bg-surface-card border border-error/25 rounded-lg p-page-margin flex flex-col gap-md">
          <div className="flex flex-col gap-xs">
            <span className="font-title text-title-md text-on-surface">
              Apagar todos os dados e recomeçar do zero
            </span>
            <p className="font-body text-body-md text-on-surface-secondary text-pretty">
              Todos os períodos, aulas, provas, revisões e anotações salvos neste aparelho
              {isSignedIn ? " e na nuvem" : ""} serão removidos permanentemente. Exporte um backup
              antes se quiser guardar uma cópia.
            </p>
          </div>

          {!confirmClearAll ? (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => setConfirmClearAll(true)}
              className={`w-full sm:w-auto sm:self-start inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-error-container text-error border border-error/25 rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45 ${FOCUS_RING}`}
            >
              <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Resetar dados da conta</span>
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-sm">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => setConfirmClearAll(false)}
                className={`inline-flex items-center justify-center px-md py-sm min-h-[40px] bg-surface-card border border-outline rounded-md font-label text-body-medium text-on-surface hover:bg-surface-subtle disabled:opacity-45 ${FOCUS_RING}`}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() =>
                  void run(
                    "clear",
                    async () => {
                      await onClearAllData();
                      setConfirmClearAll(false);
                    },
                    "Conta resetada. Todos os dados foram apagados.",
                  )
                }
                className={`inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-error text-on-error rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45 ${FOCUS_RING}`}
              >
                <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{busy === "clear" ? "Resetando…" : "Confirmar reset"}</span>
              </button>
            </div>
          )}
        </div>
      </SettingsGroup>
    </div>
  );
}
