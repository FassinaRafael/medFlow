import { useEffect, useState } from "react";
import { Mic } from "lucide-react";
import { ModalSheet } from "../ModalSheet";
import { PatientPrivacyHint } from "../PatientPrivacyHint";
import { useRetainedValue } from "../../hooks/useRetainedValue";
import { formatShortPtDate } from "../../lib/dateUtils";
import { buildDebriefNotes } from "../../lib/debriefEngine";
import {
  clearDebriefDraft,
  readDebriefDraft,
  saveDebriefDraft,
  type DebriefDraft,
} from "../../lib/debriefPrefs";
import type { FieldNotePayload } from "../../lib/fieldNoteDraft";
import { debriefKey, type FeaturedPractice } from "../../lib/practiceTabEngine";
import type { PracticeLocation, Subject } from "../../types/domain";

interface PracticeDebriefSheetProps {
  target: FeaturedPractice | null;
  subjects: Subject[];
  locations: PracticeLocation[];
  todayKey: string;
  onClose: () => void;
  /** Persists the notes; resolves when all were saved. */
  onSave: (notes: FieldNotePayload[], target: FeaturedPractice) => Promise<void>;
}

const FIELD_CLASS =
  "w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none";

export function PracticeDebriefSheet({
  target,
  subjects,
  locations,
  todayKey,
  onClose,
  onSave,
}: PracticeDebriefSheetProps) {
  const shown = useRetainedValue(target);
  const key = shown ? debriefKey(shown.classSession.id, shown.dateKey) : "";
  const [draft, setDraft] = useState<DebriefDraft>({ saw: "", did: "", research: "", dateKey: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Restore an unsaved debrief of this practice (closed by accident) when the sheet opens.
  useEffect(() => {
    if (!target) return;
    const k = debriefKey(target.classSession.id, target.dateKey);
    setDraft(
      readDebriefDraft(k, todayKey) ?? { saw: "", did: "", research: "", dateKey: target.dateKey },
    );
    setError(null);
  }, [target, todayKey]);

  if (!shown) return null;

  const subject = subjects.find((s) => s.id === shown.classSession.subjectId);
  const location = locations.find((l) => l.id === shown.classSession.locationId);

  const update = (patch: Partial<DebriefDraft>): void => {
    const next = { ...draft, ...patch };
    setDraft(next);
    saveDebriefDraft(key, next, todayKey);
  };

  const notes = buildDebriefNotes({
    saw: draft.saw,
    did: draft.did,
    research: draft.research,
    dateKey: draft.dateKey || shown.dateKey,
    semesterId: shown.classSession.semesterId,
    subjectId: shown.classSession.subjectId,
    locationId: shown.classSession.locationId,
    locationName: location?.name,
  });

  const handleSave = async (): Promise<void> => {
    if (notes.length === 0 || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(notes, shown);
      clearDebriefDraft(key, todayKey);
      onClose();
    } catch {
      setError("Não foi possível salvar o registro. Seu texto continua aqui.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      open={target !== null}
      onClose={onClose}
      title="Como foi a prática?"
      subtitle={[subject?.name, location?.name, formatShortPtDate(draft.dateKey || shown.dateKey)]
        .filter(Boolean)
        .join(" · ")}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSave();
        }}
        className="flex flex-col gap-md"
      >
        {error ? (
          <p role="alert" className="px-md py-sm rounded-md bg-error-container text-error font-body text-body-md">
            {error}
          </p>
        ) : null}

        <p className="inline-flex items-start gap-xs font-body text-body-md text-on-surface-secondary">
          <Mic className="w-4 h-4 mt-0.5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
          <span>Tudo é opcional. Dá para ditar pelo microfone do teclado.</span>
        </p>

        <div className="flex flex-col gap-xs">
          <label htmlFor="debrief-saw" className="font-label text-label-md text-on-surface">
            O que eu vi
          </label>
          <textarea
            id="debrief-saw"
            rows={3}
            value={draft.saw}
            onChange={(e) => update({ saw: e.target.value })}
            placeholder="Casos, achados, sinais que chamaram atenção…"
            aria-describedby="debrief-privacy"
            className={FIELD_CLASS}
          />
        </div>

        <div className="flex flex-col gap-xs">
          <label htmlFor="debrief-did" className="font-label text-label-md text-on-surface">
            O que eu fiz
          </label>
          <textarea
            id="debrief-did"
            rows={3}
            value={draft.did}
            onChange={(e) => update({ did: e.target.value })}
            placeholder="Procedimentos, exame físico, condutas que acompanhou…"
            aria-describedby="debrief-privacy"
            className={FIELD_CLASS}
          />
        </div>

        <div className="flex flex-col gap-xs">
          <label htmlFor="debrief-research" className="font-label text-label-md text-on-surface">
            O que preciso pesquisar
          </label>
          <textarea
            id="debrief-research"
            rows={3}
            value={draft.research}
            onChange={(e) => update({ research: e.target.value })}
            placeholder={"Uma dúvida por linha\nEx.: critérios de Light"}
            aria-describedby="debrief-research-hint debrief-privacy"
            className={FIELD_CLASS}
          />
          <p id="debrief-research-hint" className="font-label text-label-sm text-on-surface-secondary">
            Cada linha vira uma dúvida em "A pesquisar", pronta para virar tema de estudo.
          </p>
        </div>

        <div className="flex flex-col gap-xs">
          <label htmlFor="debrief-date" className="font-label text-label-md text-on-surface">
            Dia da prática
          </label>
          <input
            id="debrief-date"
            type="date"
            value={draft.dateKey || shown.dateKey}
            max={todayKey}
            onChange={(e) => update({ dateKey: e.target.value })}
            className={FIELD_CLASS}
          />
        </div>

        <PatientPrivacyHint id="debrief-privacy" />

        <button
          type="submit"
          disabled={notes.length === 0 || saving}
          className="w-full inline-flex items-center justify-center px-page-margin py-sm min-h-[44px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
        >
          {saving ? "Salvando…" : "Salvar registro"}
        </button>
      </form>
    </ModalSheet>
  );
}
