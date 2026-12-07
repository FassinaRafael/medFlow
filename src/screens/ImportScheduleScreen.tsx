import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Pencil,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { ImportSemesterBatchInput } from "../db/repository";
import {
  getClassBadgeClasses,
  getClassCardClasses,
  isFortnightlyClass,
} from "../lib/classCardStyles";
import { getWeekdayShortLabel, toDateKey } from "../lib/dateUtils";
import { formatErrorMessage } from "../lib/errorUtils";
import {
  buildScheduleAiPrompt,
  parseScheduleFromTextOrJson,
} from "../lib/scheduleImporter";
import {
  detectedClassDraftSchema,
  semesterInputSchema,
  type ClassFrequency,
  type ClassType,
  type DayOfWeek,
  type DetectedClassDraft,
  type Semester,
} from "../types/domain";

interface ImportScheduleScreenProps {
  semesters: Semester[];
  activeSemesterId?: string;
  onClose: () => void;
  onConfirmImport: (payload: ImportSemesterBatchInput) => Promise<void>;
  onNotify?: (message: string, kind?: "success" | "error") => void;
}

const FREQ_LABEL: Record<ClassFrequency, string> = {
  weekly: "Semanal",
  week_a: "Quinzenal • Semana A",
  week_b: "Quinzenal • Semana B",
};

function nextFrequency(freq: ClassFrequency): ClassFrequency {
  if (freq === "weekly") return "week_a";
  if (freq === "week_a") return "week_b";
  return "weekly";
}

function copyTextFallback(text: string): boolean {
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function ImportScheduleScreen({
  semesters,
  activeSemesterId,
  onClose,
  onConfirmImport,
  onNotify,
}: ImportScheduleScreenProps) {
  const availableSemesters = semesters.filter((s) => !s.isArchived);
  const initialExistingId =
    (activeSemesterId && availableSemesters.some((s) => s.id === activeSemesterId)
      ? activeSemesterId
      : availableSemesters[0]?.id) ?? "";
  const initialExistingSemester = availableSemesters.find((s) => s.id === initialExistingId);

  const [step, setStep] = useState<1 | 2>(1);
  const [importMode, setImportMode] = useState<"existing" | "new">(
    availableSemesters.length > 0 ? "existing" : "new",
  );
  const [existingSemesterId, setExistingSemesterId] = useState<string>(initialExistingId);
  const [replaceExistingClasses, setReplaceExistingClasses] = useState(false);

  const [semesterName, setSemesterName] = useState("7º Período (2027/1)");
  const [shortName, setShortName] = useState("7º Período");
  const [code, setCode] = useState("P7");
  const [subgroupFilter, setSubgroupFilter] = useState(
    initialExistingSemester?.subgroup || "Subgrupo 3",
  );
  const [weekAStartDate, setWeekAStartDate] = useState(toDateKey(new Date()));
  const [archivePrevious, setArchivePrevious] = useState(true);

  const [pastedText, setPastedText] = useState("");
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [drafts, setDrafts] = useState<DetectedClassDraft[]>([]);
  const [editingTempId, setEditingTempId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (importMode === "existing" && availableSemesters.length === 0) {
      setImportMode("new");
    }
  }, [importMode, availableSemesters.length]);

  useEffect(() => {
    if (!copiedPrompt) return;
    const timer = window.setTimeout(() => setCopiedPrompt(false), 2500);
    return () => window.clearTimeout(timer);
  }, [copiedPrompt]);

  const selectedExistingSemester = availableSemesters.find(
    (s) => s.id === existingSemesterId,
  );
  const aiPrompt = buildScheduleAiPrompt(subgroupFilter);

  const handleSelectExistingSemester = (nextId: string): void => {
    setExistingSemesterId(nextId);
    const found = availableSemesters.find((s) => s.id === nextId);
    if (found) {
      setSubgroupFilter(found.subgroup);
    }
  };

  const handleCopyPrompt = async (): Promise<void> => {
    setError(null);
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(aiPrompt);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      copied = copyTextFallback(aiPrompt);
    }
    if (copied) {
      setCopiedPrompt(true);
      onNotify?.("Prompt copiado para a área de transferência.");
    } else {
      setError("Não foi possível copiar automaticamente. Selecione e copie o prompt acima.");
    }
  };

  const validateDestination = (): boolean => {
    if (importMode === "existing") {
      if (!selectedExistingSemester) {
        setError("Selecione um período já criado para importar as matérias.");
        return false;
      }
      return true;
    }

    try {
      semesterInputSchema.parse({
        name: semesterName,
        shortName,
        code: code.trim().toUpperCase(),
        subgroup: subgroupFilter,
        weekAStartDate,
      });
      return true;
    } catch (err) {
      setError(formatErrorMessage(err, "Verifique os dados do novo período."));
      return false;
    }
  };

  const handleReviewSchedule = (): void => {
    setError(null);
    if (!validateDestination()) return;

    if (pastedText.trim().length === 0) {
      setError(
        "Cole no campo abaixo a resposta estruturada gerada pela IA (ou uma linha por aula).",
      );
      return;
    }

    try {
      const extracted = parseScheduleFromTextOrJson(pastedText, subgroupFilter);
      if (extracted.length === 0) {
        setError(
          "Não foi possível identificar horários no texto colado. Confira se seguiu o formato do prompt (ex.: SEG | 07:00-11:00 | Cirurgia Geral | Prática | SUBGRUPO 3 | CME | Semanal).",
        );
        return;
      }
      setDrafts(extracted);
      setEditingTempId(null);
      setStep(2);
    } catch (err) {
      setError(formatErrorMessage(err, "Erro ao processar os horários colados."));
    }
  };

  const toggleDraftSelected = (tempId: string): void => {
    setDrafts((prev) =>
      prev.map((d) => (d.tempId === tempId ? { ...d, selected: !d.selected } : d)),
    );
  };

  const cycleDraftFrequency = (tempId: string): void => {
    setDrafts((prev) =>
      prev.map((d) =>
        d.tempId === tempId ? { ...d, frequency: nextFrequency(d.frequency) } : d,
      ),
    );
  };

  const updateDraftField = <K extends keyof DetectedClassDraft>(
    tempId: string,
    key: K,
    value: DetectedClassDraft[K],
  ): void => {
    setDrafts((prev) => prev.map((d) => (d.tempId === tempId ? { ...d, [key]: value } : d)));
  };

  const updateLocationDraft = (tempId: string, nextLocation: string): void => {
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.tempId !== tempId) return d;
        const shouldSyncRoom =
          !d.roomOrObs.trim() || d.roomOrObs.trim() === d.locationName.trim();
        return {
          ...d,
          locationName: nextLocation,
          roomOrObs: shouldSyncRoom ? nextLocation : d.roomOrObs,
        };
      }),
    );
  };

  const removeDraft = (tempId: string): void => {
    setDrafts((prev) => prev.filter((d) => d.tempId !== tempId));
  };

  const selectedCount = drafts.filter((d) => d.selected).length;

  const handleConfirmBatch = async (): Promise<void> => {
    setError(null);
    if (selectedCount === 0) {
      setError("Selecione pelo menos uma aula para confirmar.");
      return;
    }
    if (!validateDestination()) return;

    try {
      for (const draft of drafts.filter((d) => d.selected)) {
        detectedClassDraftSchema.parse(draft);
      }
    } catch (err) {
      setError(formatErrorMessage(err, "Verifique os dados das aulas selecionadas."));
      return;
    }

    setSubmitting(true);
    try {
      if (importMode === "existing" && selectedExistingSemester) {
        await onConfirmImport({
          mode: "existing",
          existingSemesterId: selectedExistingSemester.id,
          replaceExistingClasses,
          drafts,
        });
      } else {
        await onConfirmImport({
          mode: "new",
          semesterName,
          shortName,
          code,
          subgroup: subgroupFilter,
          weekAStartDate,
          archivePrevious,
          drafts,
        });
      }
    } catch (err) {
      setError(formatErrorMessage(err, "Falha ao importar grade."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-surface lg:max-w-3xl lg:mx-auto lg:w-full">
      <header className="px-page-margin pt-xl pb-md lg:px-xl flex items-center justify-between gap-sm">
        <div className="flex items-center gap-md">
          <button
            type="button"
            onClick={step === 2 ? () => setStep(1) : onClose}
            aria-label={step === 2 ? "Voltar ao passo 1" : "Fechar assistente"}
            className="inline-flex items-center justify-center w-10 h-10 lg:w-9 lg:h-9 bg-surface-card text-on-surface-secondary border border-outline rounded-md shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors duration-120 ease-out hover:bg-surface-subtle hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {step === 2 ? (
              <ArrowLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
          <h1 className="font-headline text-headline-lg text-on-surface">Importar Grade</h1>
        </div>

        <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
          Passo {step} de 2
        </span>
      </header>

      {step === 1 ? (
        <main className="flex-1 px-page-margin pb-[calc(7rem+env(safe-area-inset-bottom,0px))] lg:px-xl flex flex-col gap-lg">
          {error ? (
            <p role="alert" className="px-md py-sm rounded-md bg-error-container text-error font-body text-body-md">
              {error}
            </p>
          ) : null}

          <section className="bg-surface-card border border-outline rounded-lg p-page-margin flex flex-col gap-md">
            <h2 className="font-title text-title-md text-on-surface">Destino da importação</h2>

            <div
              role="tablist"
              aria-label="Modo de importação do período"
              className="grid grid-cols-2 p-xs bg-surface-subtle border border-outline rounded-md gap-xs"
            >
              <button
                type="button"
                role="tab"
                disabled={availableSemesters.length === 0}
                aria-selected={importMode === "existing"}
                onClick={() => {
                  setImportMode("existing");
                  setError(null);
                  if (selectedExistingSemester) {
                    setSubgroupFilter(selectedExistingSemester.subgroup);
                  }
                }}
                className={`py-2 px-md min-h-[40px] rounded-sm font-label text-body-medium transition-colors duration-120 ease-out disabled:opacity-45 ${
                  importMode === "existing"
                    ? "bg-surface-card text-on-surface shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                    : "text-on-surface-secondary hover:text-on-surface"
                }`}
              >
                Período já criado
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={importMode === "new"}
                onClick={() => {
                  setImportMode("new");
                  setError(null);
                }}
                className={`py-2 px-md min-h-[40px] rounded-sm font-label text-body-medium transition-colors duration-120 ease-out ${
                  importMode === "new"
                    ? "bg-surface-card text-on-surface shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                    : "text-on-surface-secondary hover:text-on-surface"
                }`}
              >
                Criar novo período
              </button>
            </div>

            {importMode === "existing" ? (
              <div className="flex flex-col gap-md">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
                  <div className="flex flex-col gap-xs">
                    <label htmlFor="imp-existing-sem" className="font-label text-label-md text-on-surface">
                      Selecione o período
                    </label>
                    <select
                      id="imp-existing-sem"
                      value={existingSemesterId}
                      onChange={(e) => handleSelectExistingSemester(e.target.value)}
                      className="w-full px-md py-sm min-h-[40px] bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                    >
                      {availableSemesters.map((sem) => (
                        <option key={sem.id} value={sem.id}>
                          {sem.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-xs">
                    <label htmlFor="imp-subgroup-existing" className="font-label text-label-md text-on-surface">
                      Filtro do seu subgrupo
                    </label>
                    <input
                      id="imp-subgroup-existing"
                      type="text"
                      value={subgroupFilter}
                      onChange={(e) => setSubgroupFilter(e.target.value)}
                      placeholder="Ex.: Subgrupo 3"
                      className="w-full px-md py-sm min-h-[40px] bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-sm cursor-pointer min-h-[40px]">
                  <input
                    type="checkbox"
                    checked={replaceExistingClasses}
                    onChange={(e) => setReplaceExistingClasses(e.target.checked)}
                    className="w-4 h-4 rounded-sm border-outline-dashed text-primary focus:ring-primary"
                  />
                  <span className="font-body text-body-md text-on-surface">
                    Substituir aulas já cadastradas neste período (reutiliza suas disciplinas)
                  </span>
                </label>
              </div>
            ) : (
              <div className="flex flex-col gap-md">
                <div className="flex flex-col gap-xs">
                  <label htmlFor="imp-sem-name" className="font-label text-label-md text-on-surface">
                    Nome do período
                  </label>
                  <input
                    id="imp-sem-name"
                    type="text"
                    value={semesterName}
                    onChange={(e) => setSemesterName(e.target.value)}
                    className="w-full px-md py-sm min-h-[40px] bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-sm">
                  <div className="flex flex-col gap-xs">
                    <label htmlFor="imp-short" className="font-label text-label-md text-on-surface">
                      Título curto
                    </label>
                    <input
                      id="imp-short"
                      type="text"
                      value={shortName}
                      onChange={(e) => setShortName(e.target.value)}
                      className="w-full px-md py-sm min-h-[40px] bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-xs">
                    <label htmlFor="imp-code" className="font-label text-label-md text-on-surface">
                      Sigla
                    </label>
                    <input
                      id="imp-code"
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      maxLength={8}
                      className="w-full px-md py-sm min-h-[40px] bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-sm">
                  <div className="flex flex-col gap-xs">
                    <label htmlFor="imp-subgroup" className="font-label text-label-md text-on-surface">
                      Filtro do seu subgrupo
                    </label>
                    <input
                      id="imp-subgroup"
                      type="text"
                      value={subgroupFilter}
                      onChange={(e) => setSubgroupFilter(e.target.value)}
                      placeholder="Ex.: Subgrupo 3"
                      className="w-full px-md py-sm min-h-[40px] bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-xs">
                    <label htmlFor="imp-weeka" className="font-label text-label-md text-on-surface">
                      Data-base Semana A
                    </label>
                    <input
                      id="imp-weeka"
                      type="date"
                      value={weekAStartDate}
                      onChange={(e) => setWeekAStartDate(e.target.value)}
                      className="w-full px-md py-sm min-h-[40px] bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-sm cursor-pointer min-h-[40px]">
                  <input
                    type="checkbox"
                    checked={archivePrevious}
                    onChange={(e) => setArchivePrevious(e.target.checked)}
                    className="w-4 h-4 rounded-sm border-outline-dashed text-primary focus:ring-primary"
                  />
                  <span className="font-body text-body-md text-on-surface">
                    Arquivar período anterior ao concluir
                  </span>
                </label>
              </div>
            )}
          </section>

          <section className="bg-surface-card border border-outline rounded-lg p-page-margin flex flex-col gap-md">
            <div className="flex items-start gap-sm">
              <div className="w-9 h-9 rounded-md bg-primary-container text-primary flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-xs">
                <h2 className="font-title text-title-md text-on-surface">
                  Como extrair sua grade com IA (foto, print ou PDF)
                </h2>
                <p className="font-body text-body-md text-on-surface-secondary">
                  Use qualquer IA (ChatGPT, Gemini ou Claude) para transformar a imagem da faculdade
                  no formato aceito pelo MedFlow em 3 passos rápidos:
                </p>
              </div>
            </div>

            <ol className="flex flex-col gap-xs font-body text-body-md text-on-surface bg-surface border border-outline rounded-md p-md tabular-nums">
              <li>
                <strong>1.</strong> Confira o seu subgrupo acima e toque em <strong>Copiar prompt</strong>.
              </li>
              <li>
                <strong>2.</strong> Envie a foto, print ou PDF da grade da turma junto com esse prompt no ChatGPT ou Gemini.
              </li>
              <li>
                <strong>3.</strong> Copie as linhas que a IA responder e cole no campo abaixo para revisar.
              </li>
            </ol>

            <div className="flex flex-col gap-xs">
              <div className="flex items-center justify-between gap-sm">
                <span className="font-label text-label-md text-on-surface">
                  Prompt pronto para copiar
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyPrompt()}
                  className="inline-flex items-center gap-xs px-md py-xs min-h-[40px] rounded-md bg-primary-container text-on-primary-container font-label text-label-md hover:opacity-85"
                >
                  {copiedPrompt ? (
                    <>
                      <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span>Prompt copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span>Copiar prompt</span>
                    </>
                  )}
                </button>
              </div>

              <pre className="w-full max-h-44 overflow-y-auto whitespace-pre-wrap break-words bg-surface border border-outline rounded-md p-md font-body text-label-md text-on-surface-secondary leading-relaxed">
                {aiPrompt}
              </pre>
            </div>

            <div className="flex flex-col gap-xs">
              <label htmlFor="imp-text" className="font-label text-label-md text-on-surface">
                Cole aqui a resposta da IA (texto estruturado)
              </label>
              <textarea
                id="imp-text"
                rows={6}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="SEG | 07:00-11:00 | Cirurgia Geral | Prática | SUBGRUPO 3 | CME Aprígio | Quinzenal A | Dr. Silva"
                className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
          </section>

          <footer className="fixed bottom-0 left-0 right-0 lg:left-[220px] z-40 bg-surface-card/90 backdrop-blur-md border-t border-outline px-page-margin pt-page-margin pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
            <div className="max-w-[560px] lg:max-w-3xl lg:px-sm mx-auto">
              <button
                type="button"
                onClick={handleReviewSchedule}
                className="w-full inline-flex items-center justify-center px-page-margin py-md min-h-[44px] bg-primary text-on-primary rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90"
              >
                Revisar horários
              </button>
            </div>
          </footer>
        </main>
      ) : (
        <>
          <main className="flex-1 px-page-margin pb-[calc(7rem+env(safe-area-inset-bottom,0px))] lg:px-xl flex flex-col gap-md">
            {error ? (
              <p role="alert" className="px-md py-sm rounded-md bg-error-container text-error font-body text-body-md">
                {error}
              </p>
            ) : null}

            {/* Resumo da Extração */}
            <div
              role="status"
              className="bg-practice-container border border-practice/25 rounded-lg p-md flex items-center gap-sm"
            >
              <CheckCircle2
                className="w-4 h-4 text-on-practice-container shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <p className="font-body text-body-medium text-on-practice-container tabular-nums text-pretty">
                {drafts.length} horários identificados para TODOS e {subgroupFilter || "Subgrupo 3"}
              </p>
            </div>

            <section aria-labelledby="review-list-heading" className="flex flex-col gap-sm">
              <div className="flex items-center justify-between">
                <h2 id="review-list-heading" className="font-title text-title-md text-on-surface">
                  Aulas detectadas
                </h2>
                <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                  {selectedCount} de {drafts.length} confirmadas
                </span>
              </div>

              <div className="flex flex-col gap-sm">
                {drafts.map((draft) => {
                  const isPractice = draft.classType === "practice";
                  const isFortnightly = isFortnightlyClass(draft.frequency);
                  const isEditing = editingTempId === draft.tempId;
                  const hasInvalidTime = draft.endTime <= draft.startTime;

                  return (
                    <article
                      key={draft.tempId}
                      className={`rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-md flex flex-col gap-sm ${getClassCardClasses(
                        { isPractice, isFortnightly, interactive: false },
                      )}`}
                    >
                      <div className="flex items-start gap-sm">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={draft.selected}
                          aria-label={`Confirmar ${draft.subjectName}`}
                          onClick={() => toggleDraftSelected(draft.tempId)}
                          className="w-11 h-11 -m-2.5 flex items-center justify-center shrink-0 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <span
                            className={`w-5 h-5 rounded-sm flex items-center justify-center transition-colors duration-120 ease-out ${
                              draft.selected
                                ? "bg-primary border border-primary"
                                : "bg-surface-card border border-outline-dashed"
                            }`}
                          >
                            {draft.selected ? (
                              <Check
                                className="w-3.5 h-3.5 text-on-primary"
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                            ) : null}
                          </span>
                        </button>

                        <div className="flex-1 flex flex-col gap-xs min-w-0">
                          <div className="flex items-center gap-xs flex-wrap">
                            <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                              {getWeekdayShortLabel(draft.dayOfWeek)} • {draft.startTime} –{" "}
                              {draft.endTime}
                            </span>
                            <span
                              className={`inline-flex items-center px-xs py-[1px] rounded font-label text-label-sm ${
                                isPractice
                                  ? "bg-practice-container text-on-practice-container"
                                  : "bg-theory-container text-theory"
                              }`}
                            >
                              {isPractice ? "Prática" : "Teórica"}
                            </span>
                          </div>
                          <h3 className="font-title text-title-md text-on-surface truncate">
                            {draft.subjectName}
                            {isPractice && draft.locationName ? ` · ${draft.locationName}` : ""}
                          </h3>
                          <div className="pt-xs">
                            <button
                              type="button"
                              aria-label={`Alternar frequência de ${draft.subjectName} (atual: ${FREQ_LABEL[draft.frequency]})`}
                              onClick={() => cycleDraftFrequency(draft.tempId)}
                              className={`inline-flex items-center gap-xs px-sm py-2 min-h-[40px] rounded-full font-label text-label-sm transition-opacity duration-120 ease-out hover:opacity-85 ${getClassBadgeClasses(
                                isPractice,
                                isFortnightly,
                              )}`}
                            >
                              <span>
                                {draft.frequency === "weekly"
                                  ? `Semanal • ${draft.groupLabel}`
                                  : `${FREQ_LABEL[draft.frequency]} • ${draft.groupLabel}`}
                              </span>
                              <ChevronDown
                                className="w-3 h-3 shrink-0"
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-sm shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingTempId(isEditing ? null : draft.tempId)
                            }
                            aria-label={`Editar ${draft.subjectName}`}
                            className="inline-flex items-center justify-center w-10 h-10 rounded-md text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          >
                            <Pencil className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeDraft(draft.tempId)}
                            aria-label={`Remover ${draft.subjectName}`}
                            className="inline-flex items-center justify-center w-10 h-10 rounded-md text-on-surface-secondary hover:bg-error-container hover:text-error focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {hasInvalidTime ? (
                        <p role="alert" className="font-label text-label-sm text-error">
                          O horário final deve ser maior que o inicial.
                        </p>
                      ) : null}

                      {isEditing ? (
                        <div className="pt-sm border-t border-outline grid grid-cols-2 gap-sm">
                          <input
                            type="text"
                            aria-label="Nome da disciplina"
                            value={draft.subjectName}
                            onChange={(e) =>
                              updateDraftField(draft.tempId, "subjectName", e.target.value)
                            }
                            placeholder="Nome da disciplina"
                            className="col-span-2 px-md py-sm min-h-[40px] bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                          />
                          <select
                            aria-label="Dia da semana"
                            value={draft.dayOfWeek}
                            onChange={(e) =>
                              updateDraftField(
                                draft.tempId,
                                "dayOfWeek",
                                Number(e.target.value) as DayOfWeek,
                              )
                            }
                            className="px-md py-sm min-h-[40px] bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                          >
                            <option value={1}>Segunda</option>
                            <option value={2}>Terça</option>
                            <option value={3}>Quarta</option>
                            <option value={4}>Quinta</option>
                            <option value={5}>Sexta</option>
                          </select>
                          <select
                            aria-label="Tipo de aula"
                            value={draft.classType}
                            onChange={(e) =>
                              updateDraftField(
                                draft.tempId,
                                "classType",
                                e.target.value as ClassType,
                              )
                            }
                            className="px-md py-sm min-h-[40px] bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                          >
                            <option value="theory">Teórica</option>
                            <option value="practice">Prática</option>
                          </select>
                          <input
                            type="time"
                            aria-label="Início"
                            value={draft.startTime}
                            onChange={(e) =>
                              updateDraftField(draft.tempId, "startTime", e.target.value)
                            }
                            className="px-md py-sm min-h-[40px] bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                          />
                          <input
                            type="time"
                            aria-label="Término"
                            value={draft.endTime}
                            onChange={(e) =>
                              updateDraftField(draft.tempId, "endTime", e.target.value)
                            }
                            className="px-md py-sm min-h-[40px] bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                          />
                          <input
                            type="text"
                            aria-label="Grupo ou turma"
                            value={draft.groupLabel}
                            onChange={(e) =>
                              updateDraftField(draft.tempId, "groupLabel", e.target.value)
                            }
                            placeholder="Grupo (ex.: TODOS)"
                            className="px-md py-sm min-h-[40px] bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                          />
                          <input
                            type="text"
                            aria-label="Local"
                            value={draft.locationName}
                            onChange={(e) =>
                              updateLocationDraft(draft.tempId, e.target.value)
                            }
                            placeholder="Local"
                            className="px-md py-sm min-h-[40px] bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                          />
                          <input
                            type="text"
                            aria-label="Professor(a)"
                            value={draft.professor}
                            onChange={(e) =>
                              updateDraftField(draft.tempId, "professor", e.target.value)
                            }
                            placeholder="Professor(a)"
                            className="px-md py-sm min-h-[40px] bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                          />
                          <input
                            type="text"
                            aria-label="Sala ou observação"
                            value={draft.roomOrObs}
                            onChange={(e) =>
                              updateDraftField(draft.tempId, "roomOrObs", e.target.value)
                            }
                            placeholder="Sala / observação"
                            className="px-md py-sm min-h-[40px] bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                          />
                        </div>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            </section>
          </main>

          <footer className="fixed bottom-0 left-0 right-0 lg:left-[220px] z-40 bg-surface-card/90 backdrop-blur-md border-t border-outline px-page-margin pt-page-margin pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
            <div className="max-w-[560px] lg:max-w-3xl lg:px-sm mx-auto">
              <button
                type="button"
                disabled={submitting || selectedCount === 0}
                onClick={() => void handleConfirmBatch()}
                className="w-full inline-flex items-center justify-center px-page-margin py-md min-h-[44px] bg-primary text-on-primary rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 disabled:opacity-45"
              >
                {submitting
                  ? "Importando aulas..."
                  : importMode === "existing"
                    ? `Confirmar e importar para ${selectedExistingSemester?.shortName ?? "período"}`
                    : `Confirmar e criar ${shortName}`}
              </button>
            </div>
          </footer>
        </>
      )}
    </div>
  );
}
