import { useEffect, useState } from "react";
import { DEFAULT_DIGEST_PREFS, type DigestPrefs } from "../lib/digestScheduler";
import { DIGEST_TIME_OPTIONS, loadDigestPrefs, saveDigestPrefs } from "../lib/digestPrefsStore";
import { formatErrorMessage } from "../lib/errorUtils";
import { Skeleton, SkeletonGroup } from "./Skeleton";

interface DailyDigestSettingsProps {
  userId: string;
  onNotify?: (message: string, kind?: "success" | "error") => void;
}

const CATEGORIES = [
  { key: "includeExams", label: "Provas" },
  { key: "includeAbsences", label: "Faltas" },
  { key: "includeReviews", label: "Revisões" },
] as const;

/** Daily digest push settings (time and categories), stored in `notification_prefs`. */
export function DailyDigestSettings({ userId, onNotify }: DailyDigestSettingsProps) {
  const [prefs, setPrefs] = useState<DigestPrefs | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    loadDigestPrefs(userId)
      .then((loaded) => {
        if (active) setPrefs(loaded);
      })
      .catch(() => {
        // Offline or table missing: show defaults; saving will report the error.
        if (active) setPrefs(DEFAULT_DIGEST_PREFS);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  async function update(next: DigestPrefs): Promise<void> {
    if (!prefs) return;
    const previous = prefs;
    setPrefs(next);
    setSaving(true);
    try {
      await saveDigestPrefs(userId, next);
    } catch (err) {
      setPrefs(previous);
      onNotify?.(formatErrorMessage(err, "Não foi possível salvar o resumo diário."), "error");
    } finally {
      setSaving(false);
    }
  }

  if (!prefs) {
    return (
      <SkeletonGroup label="Carregando resumo diário" className="px-page-margin py-md flex flex-col gap-md">
        <div className="flex items-center justify-between gap-md">
          <div className="flex flex-col gap-xs flex-1">
            <Skeleton className="h-4 w-32 rounded-sm" />
            <Skeleton className="h-3 w-56 max-w-full rounded-sm" />
          </div>
          <Skeleton className="h-6 w-11 rounded-full shrink-0" />
        </div>
        <Skeleton className="h-10 w-full rounded-md" />
      </SkeletonGroup>
    );
  }

  const noCategory = !prefs.includeExams && !prefs.includeAbsences && !prefs.includeReviews;

  return (
    <div className="px-page-margin py-md flex flex-col gap-md">
      <div className="flex items-center justify-between gap-md">
        <div className="flex flex-col min-w-0">
          <span id="digest-toggle-label" className="font-body text-body-medium text-on-surface">
            Resumo diário
          </span>
          <span className="font-label text-label-sm text-on-surface-secondary text-pretty">
            Uma notificação por dia, só quando houver algo pendente.
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={prefs.digestEnabled}
          aria-labelledby="digest-toggle-label"
          disabled={saving}
          onClick={() => void update({ ...prefs, digestEnabled: !prefs.digestEnabled })}
          className={`relative inline-flex items-center w-11 h-6 rounded-full shrink-0 transition-colors duration-120 ease-out disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
            prefs.digestEnabled ? "bg-primary" : "bg-outline-dashed"
          }`}
        >
          <span
            aria-hidden="true"
            className={`inline-block w-5 h-5 rounded-full bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.16)] transition-transform duration-120 ease-out ${
              prefs.digestEnabled ? "translate-x-[22px]" : "translate-x-[2px]"
            }`}
          />
        </button>
      </div>

      {prefs.digestEnabled ? (
        <>
          <label className="flex items-center justify-between gap-md">
            <span className="font-body text-body-md text-on-surface">Horário</span>
            <select
              value={prefs.digestTime}
              disabled={saving}
              onChange={(e) => void update({ ...prefs, digestTime: e.target.value })}
              className="min-h-[40px] px-md bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface tabular-nums focus:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-45"
            >
              {DIGEST_TIME_OPTIONS.map((time) => (
                <option key={time} value={time}>
                  {time}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-col gap-xs">
            <span className="font-body text-body-md text-on-surface">Incluir</span>
            <div className="flex flex-wrap gap-xs" role="group" aria-label="O que incluir no resumo diário">
              {CATEGORIES.map(({ key, label }) => {
                const on = prefs[key];
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={on}
                    disabled={saving}
                    onClick={() => void update({ ...prefs, [key]: !on })}
                    className={`min-h-[40px] lg:min-h-[32px] px-md rounded-full border font-label text-label-md transition-colors duration-120 ease-out disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                      on
                        ? "bg-primary-container border-primary/30 text-on-primary-container"
                        : "bg-surface-card border-outline text-on-surface-secondary hover:bg-surface-subtle"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {noCategory ? (
              <span className="font-label text-label-sm text-warning" role="status">
                Nada selecionado: o resumo não será enviado.
              </span>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
