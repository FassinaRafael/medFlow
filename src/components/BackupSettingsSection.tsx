import { useRef, useState, type ChangeEvent } from "react";
import { Download, Upload } from "lucide-react";
import {
  MAX_BACKUP_BYTES,
  parseBackupJson,
  summarizeBackup,
  type ParsedBackup,
} from "../lib/backupImport";
import type { LocalSnapshot } from "../lib/cloudSync";
import { formatErrorMessage } from "../lib/errorUtils";

interface BackupSettingsSectionProps {
  isSignedIn: boolean;
  onExportBackup: () => Promise<void>;
  onRestoreBackup: (snapshot: LocalSnapshot) => Promise<void>;
  onNotify?: (message: string, kind?: "success" | "error") => void;
}

const SECONDARY_BUTTON =
  "inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-surface-card text-on-surface border border-outline rounded-md font-label text-body-medium transition-colors duration-120 ease-out hover:bg-surface-subtle disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function formatExportedAt(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function BackupSettingsSection({
  isSignedIn,
  onExportBackup,
  onRestoreBackup,
  onNotify,
}: BackupSettingsSectionProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"export" | "read" | "restore" | null>(null);
  const [pending, setPending] = useState<ParsedBackup | null>(null);
  const [error, setError] = useState<string | null>(null);

  const notify = (message: string, kind: "success" | "error"): void => {
    onNotify?.(message, kind);
  };

  const handleExport = async (): Promise<void> => {
    setBusy("export");
    try {
      await onExportBackup();
      notify("Backup exportado.", "success");
    } catch (err) {
      notify(formatErrorMessage(err, "Não foi possível exportar o backup."), "error");
    } finally {
      setBusy(null);
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    // Reset so picking the same file again still fires `change`.
    event.target.value = "";
    if (!file) return;

    setError(null);
    setPending(null);
    if (file.size > MAX_BACKUP_BYTES) {
      setError("Arquivo grande demais para ser um backup do MedFlow.");
      return;
    }

    setBusy("read");
    try {
      const result = parseBackupJson(await file.text());
      if (result.ok) {
        setPending(result.backup);
      } else {
        setError(result.error);
      }
    } catch {
      setError("Não foi possível ler o arquivo.");
    } finally {
      setBusy(null);
    }
  };

  const handleConfirmRestore = async (): Promise<void> => {
    if (!pending) return;
    setBusy("restore");
    try {
      await onRestoreBackup(pending.snapshot);
      setPending(null);
      notify("Backup restaurado.", "success");
    } catch (err) {
      notify(formatErrorMessage(err, "Não foi possível restaurar o backup."), "error");
    } finally {
      setBusy(null);
    }
  };

  const exportedAt = pending ? formatExportedAt(pending.exportedAt) : null;

  return (
    <section aria-labelledby="section-data" className="flex flex-col gap-sm">
      <h2 id="section-data" className="font-title text-title-md text-on-surface">
        Seus dados
      </h2>

      <div className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-page-margin flex flex-col gap-md">
        <div className="flex flex-col gap-xs">
          <h3 className="font-title text-title-md text-on-surface">Backup</h3>
          <p className="font-body text-body-md text-on-surface-secondary text-pretty">
            Exporte um arquivo JSON com períodos, aulas, provas, temas, revisões e anotações deste
            aparelho. Guarde uma cópia, principalmente se você usa o app sem conta.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-sm">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handleExport()}
            className={SECONDARY_BUTTON}
          >
            <Download className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{busy === "export" ? "Exportando…" : "Exportar backup"}</span>
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => fileInputRef.current?.click()}
            className={SECONDARY_BUTTON}
          >
            <Upload className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{busy === "read" ? "Lendo arquivo…" : "Restaurar backup"}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => void handleFileChange(event)}
          />
        </div>

        {error ? (
          <p role="alert" className="font-body text-body-md text-error">
            {error}
          </p>
        ) : null}

        {pending ? (
          <div
            role="alertdialog"
            aria-labelledby="restore-backup-title"
            aria-describedby="restore-backup-desc"
            className="bg-surface border border-warning/40 rounded-lg p-md flex flex-col gap-sm"
          >
            <span id="restore-backup-title" className="font-label text-label-md text-on-surface">
              {exportedAt ? `Backup de ${exportedAt}` : "Backup selecionado"}:{" "}
              <span className="tabular-nums">{summarizeBackup(pending.snapshot)}</span>
            </span>
            <p
              id="restore-backup-desc"
              className="font-body text-body-md text-on-surface-secondary text-pretty"
            >
              Restaurar substitui tudo o que está neste aparelho
              {isSignedIn ? " e na sua conta na nuvem" : ""} pelo conteúdo do arquivo. Não dá para
              desfazer; exporte um backup antes se quiser guardar o estado atual.
            </p>
            <div className="grid grid-cols-2 gap-sm">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => setPending(null)}
                className={SECONDARY_BUTTON}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleConfirmRestore()}
                className="inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {busy === "restore" ? "Restaurando…" : "Substituir dados"}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
