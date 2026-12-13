import { toDateKey } from "./dateUtils";

/** File name for a JSON backup, using the device's local date: `medflow-backup-YYYY-MM-DD.json`. */
export function buildBackupFileName(date: Date): string {
  return `medflow-backup-${toDateKey(date)}.json`;
}

/** Triggers a browser download of `content` as a JSON file. */
export function downloadJsonFile(fileName: string, content: string): void {
  const blob = new Blob([content], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Revoke on the next tick so Safari has time to start the download.
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
