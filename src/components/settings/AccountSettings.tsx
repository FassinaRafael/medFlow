import type { User } from "@supabase/supabase-js";
import { Cloud, CloudOff, RefreshCw } from "lucide-react";
import type { CloudSyncState } from "../../lib/cloudSync";
import { FOCUS_RING, SETTINGS_CARD, SettingsGroup } from "./SettingsPrimitives";
import { useSettingsAction, type SettingsNotify } from "./useSettingsAction";

interface AccountSettingsProps {
  user: User | null;
  syncState: CloudSyncState;
  onOpenAuth: () => void;
  onSyncNow: () => Promise<void>;
  onNotify: SettingsNotify;
}

function formatLastSync(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const time = date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay
    ? `Última sincronização às ${time}`
    : `Última sincronização em ${date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}, ${time}`;
}

export function AccountSettings({
  user,
  syncState,
  onOpenAuth,
  onSyncNow,
  onNotify,
}: AccountSettingsProps) {
  const { busy, run } = useSettingsAction<"sync">(onNotify);
  const syncing = syncState.status === "syncing" || busy === "sync";
  const lastSync = user ? formatLastSync(syncState.lastSyncedAt) : null;

  const statusText = user
    ? syncState.status === "syncing"
      ? "Sincronizando dados…"
      : syncState.status === "error"
        ? syncState.errorMessage || "Erro de sincronização"
        : "Sincronizado entre seus aparelhos"
    : "Seus dados ficam só neste aparelho. Entre para salvar na nuvem e usar em vários aparelhos.";

  return (
    <div className="flex flex-col gap-lg">
      <SettingsGroup>
        <div className={`${SETTINGS_CARD} p-page-margin flex flex-col gap-md`}>
          <div className="flex items-start gap-md min-w-0">
            <div
              className={`w-11 h-11 rounded-md flex items-center justify-center shrink-0 ${
                user && syncState.status === "error"
                  ? "bg-error-container text-error"
                  : "bg-primary-container text-primary"
              }`}
            >
              {user ? (
                <Cloud className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <CloudOff className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              )}
            </div>
            <div className="flex flex-col gap-xs min-w-0">
              <span className="font-title text-title-md text-on-surface truncate">
                {user ? user.email : "Modo local (sem conta)"}
              </span>
              <p
                role="status"
                className={`font-body text-body-md text-pretty ${
                  user && syncState.status === "error" ? "text-error" : "text-on-surface-secondary"
                }`}
              >
                {statusText}
              </p>
              {lastSync ? (
                <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                  {lastSync}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap gap-sm">
            {user ? (
              <button
                type="button"
                disabled={busy !== null || syncState.status === "syncing"}
                onClick={() => void run("sync", onSyncNow, "Sincronização concluída.")}
                className={`inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-surface-card text-on-surface border border-outline rounded-md font-label text-body-medium transition-colors duration-120 ease-out hover:bg-surface-subtle disabled:opacity-45 ${FOCUS_RING}`}
              >
                <RefreshCw
                  className={`w-4 h-4 ${syncing ? "animate-spin text-primary" : ""}`}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{syncing ? "Sincronizando…" : "Sincronizar agora"}</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={onOpenAuth}
              className={`inline-flex items-center justify-center px-md py-sm min-h-[40px] rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 ${FOCUS_RING} ${
                user
                  ? "bg-surface-card text-on-surface border border-outline"
                  : "bg-primary text-on-primary"
              }`}
            >
              {user ? "Gerenciar conta" : "Entrar ou criar conta"}
            </button>
          </div>
        </div>
      </SettingsGroup>
    </div>
  );
}
