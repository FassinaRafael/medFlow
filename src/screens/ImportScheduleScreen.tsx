import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Copy,
  ExternalLink,
  Pencil,
  PlayCircle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { ImportVideoGuideModal } from "../components/ImportVideoGuideModal";
import type { ImportSemesterBatchInput } from "../db/repository";
import { logAppEvent } from "../lib/appLogger";
import {
  getClassBadgeClasses,
  getClassCardClasses,
  isFortnightlyClass,
} from "../lib/classCardStyles";
import { copyTextToClipboard, readTextFromClipboard } from "../lib/clipboardUtils";
import { getWeekdayShortLabel, toDateKey } from "../lib/dateUtils";
import { formatErrorMessage } from "../lib/errorUtils";
import {
  buildSampleScheduleExample,
  buildScheduleAiPrompt,
  buildScheduleAiRepairPrompt,
  matchesSubgroupFilter,
  parseScheduleWithDiagnostics,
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

import { SlidingPill } from "../components/MotionPrimitives";
interface ImportScheduleScreenProps {
  semesters: Semester[];
  activeSemesterId?: string;
  onClose: () => void;
  onConfirmImport: (payload: ImportSemesterBatchInput) => Promise<void>;
  onNotify?: (message: string, kind?: "success" | "error") => void;
}

const IMPORT_VIDEO_GUIDE_SEEN_KEY = "medflow_import_video_guide_seen_v1";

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

function inferSemesterShortAndCode(name: string): { shortName: string; code: string } | null {
  const clean = name.trim();
  if (!clean) return null;
  const ordinalMatch = clean.match(/(\d+)\s*[º°o]/i);
  if (ordinalMatch) {
    const num = ordinalMatch[1];
    return { shortName: `${num}º Período`, code: `P${num}` };
  }
  const pCodeMatch = clean.match(/\bP(\d{1,2}[A-Z]?)\b/i);
  if (pCodeMatch) {
    const token = pCodeMatch[1].toUpperCase();
    return { shortName: clean.slice(0, 24), code: `P${token}`.slice(0, 8) };
  }
  const letters = clean.replace(/[^A-Za-z0-9]/g, "").slice(0, 6).toUpperCase();
  return {
    shortName: clean.slice(0, 24),
    code: letters || "PER",
  };
}

type ParseRecoveryState =
  | null
  | { kind: "filtered_all"; totalFound: number }
  | { kind: "no_valid_lines" };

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
  const [sourceMode, setSourceMode] = useState<"ai" | "classmate">("ai");
  const [importMode, setImportMode] = useState<"existing" | "new">(
    availableSemesters.length > 0 ? "existing" : "new",
  );
  const [destinationExpanded, setDestinationExpanded] = useState(false);
  const [advancedNewOpen, setAdvancedNewOpen] = useState(false);

  const [existingSemesterId, setExistingSemesterId] = useState<string>(initialExistingId);
  const [replaceExistingClasses, setReplaceExistingClasses] = useState(false);

  const [semesterName, setSemesterName] = useState("7º Período (2027/1)");
  const [shortName, setShortName] = useState("7º Período");
  const [code, setCode] = useState("P7");
  const [shortManuallyEdited, setShortManuallyEdited] = useState(false);
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);
  const [subgroupFilter, setSubgroupFilter] = useState(
    initialExistingSemester?.subgroup || "Subgrupo 3",
  );
  const [weekAStartDate, setWeekAStartDate] = useState(toDateKey(new Date()));
  const [archivePrevious, setArchivePrevious] = useState(true);

  const [showRawPrompt, setShowRawPrompt] = useState(false);
  const [showExampleOutput, setShowExampleOutput] = useState(false);
  const [pastedText, setPastedText] = useState("");
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedRepairPrompt, setCopiedRepairPrompt] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parseRecovery, setParseRecovery] = useState<ParseRecoveryState>(null);

  const [drafts, setDrafts] = useState<DetectedClassDraft[]>([]);
  const [importedAllWithoutFilter, setImportedAllWithoutFilter] = useState(false);
  const [editingTempId, setEditingTempId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [videoGuideOpen, setVideoGuideOpen] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(IMPORT_VIDEO_GUIDE_SEEN_KEY) !== "true";
    } catch {
      return false;
    }
  });

  const handleCloseVideoGuide = (dontShowAgain: boolean): void => {
    setVideoGuideOpen(false);
    if (!dontShowAgain) return;
    try {
      window.localStorage.setItem(IMPORT_VIDEO_GUIDE_SEEN_KEY, "true");
    } catch {
      // Ignore storage failures in private browsing modes
    }
  };

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (importMode === "existing" && availableSemesters.length === 0) {
      setImportMode("new");
      return;
    }
    if (
      availableSemesters.length > 0 &&
      (!existingSemesterId || !availableSemesters.some((s) => s.id === existingSemesterId))
    ) {
      setExistingSemesterId(availableSemesters[0].id);
      setSubgroupFilter(availableSemesters[0].subgroup);
    }
  }, [importMode, availableSemesters, existingSemesterId]);

  useEffect(() => {
    if (!copiedPrompt) return;
    const timer = window.setTimeout(() => setCopiedPrompt(false), 2500);
    return () => window.clearTimeout(timer);
  }, [copiedPrompt]);

  useEffect(() => {
    if (!copiedRepairPrompt) return;
    const timer = window.setTimeout(() => setCopiedRepairPrompt(false), 2500);
    return () => window.clearTimeout(timer);
  }, [copiedRepairPrompt]);

  const selectedExistingSemester = availableSemesters.find(
    (s) => s.id === existingSemesterId,
  );
  const aiPrompt = buildScheduleAiPrompt(subgroupFilter);
  const sampleExample = buildSampleScheduleExample(subgroupFilter);

  const handleSelectExistingSemester = (nextId: string): void => {
    setExistingSemesterId(nextId);
    const found = availableSemesters.find((s) => s.id === nextId);
    if (found) {
      setSubgroupFilter(found.subgroup);
    }
  };

  const handleSemesterNameChange = (nextName: string): void => {
    setSemesterName(nextName);
    const inferred = inferSemesterShortAndCode(nextName);
    if (inferred) {
      if (!shortManuallyEdited) setShortName(inferred.shortName);
      if (!codeManuallyEdited) setCode(inferred.code);
    }
  };

  const handleCopyPrompt = async (): Promise<void> => {
    setError(null);
    const copied = await copyTextToClipboard(aiPrompt);
    if (copied) {
      setCopiedPrompt(true);
      onNotify?.("Comando copiado! Agora envie junto com a grade na sua IA.");
    } else {
      setShowRawPrompt(true);
      setError("Não foi possível copiar automaticamente. Copie o comando aberto abaixo.");
    }
  };

  const handleCopyRepairPrompt = async (): Promise<void> => {
    const repairText = buildScheduleAiRepairPrompt(subgroupFilter);
    const copied = await copyTextToClipboard(repairText);
    if (copied) {
      setCopiedRepairPrompt(true);
      onNotify?.("Pedido de correção copiado! Envie essa mensagem no mesmo chat da IA.");
    } else {
      onNotify?.("Não foi possível copiar o pedido de correção.", "error");
    }
  };

  const handlePasteFromClipboard = async (): Promise<void> => {
    setError(null);
    setParseRecovery(null);
    const clip = await readTextFromClipboard();
    if (clip && clip.trim().length > 0) {
      setPastedText(clip);
      onNotify?.("Texto colado da área de transferência.");
      return;
    }
    textareaRef.current?.focus();
    onNotify?.("Toque e segure no campo abaixo para colar.");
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
      setDestinationExpanded(true);
      setAdvancedNewOpen(true);
      setError(formatErrorMessage(err, "Verifique os dados do novo período."));
      return false;
    }
  };

  const handleReviewSchedule = (forceIgnoreSubgroupFilter = false): void => {
    setError(null);
    setParseRecovery(null);
    if (!validateDestination()) return;

    if (pastedText.trim().length === 0) {
      setError(
        sourceMode === "classmate"
          ? "Cole a mensagem de grade enviada pelo seu colega no campo abaixo."
          : "Cole no campo abaixo a resposta gerada pela IA.",
      );
      return;
    }

    const ignoreFilter = sourceMode === "classmate" || forceIgnoreSubgroupFilter;

    try {
      const result = parseScheduleWithDiagnostics(pastedText, subgroupFilter, {
        ignoreSubgroupFilter: ignoreFilter,
      });

      if (result.drafts.length === 0) {
        if (result.totalValidBeforeFilter > 0 && !ignoreFilter) {
          setParseRecovery({
            kind: "filtered_all",
            totalFound: result.totalValidBeforeFilter,
          });
          setError(
            `Encontramos ${result.totalValidBeforeFilter} ${
              result.totalValidBeforeFilter === 1 ? "aula válida" : "aulas válidas"
            }, mas nenhuma bateu com o filtro "${subgroupFilter}".`,
          );
          void logAppEvent({
            level: "warn",
            event: "schedule_import_parse_failed",
            message: "Filtered all parsed classes by subgroup",
            metadata: {
              sourceMode,
              recoveryKind: "filtered_all",
              totalValidBeforeFilter: result.totalValidBeforeFilter,
            },
          });
          return;
        }

        setParseRecovery({ kind: "no_valid_lines" });
        setError(
          sourceMode === "classmate"
            ? "Não foi possível identificar aulas na mensagem colada. Confira se o colega enviou usando 'Compartilhar grade' do MedFlow."
            : "Não encontramos aulas no formato esperado. Peça para a IA reescrever apenas as linhas no padrão.",
        );
        void logAppEvent({
          level: "warn",
          event: "schedule_import_parse_failed",
          message: "No valid schedule lines found",
          metadata: {
            sourceMode,
            recoveryKind: "no_valid_lines",
            totalValidBeforeFilter: result.totalValidBeforeFilter,
          },
        });
        return;
      }

      setDrafts(result.drafts);
      setImportedAllWithoutFilter(ignoreFilter);
      setEditingTempId(null);
      setStep(2);
    } catch (err) {
      setParseRecovery({ kind: "no_valid_lines" });
      const msg = formatErrorMessage(err, "Erro ao processar os horários colados.");
      setError(msg);
      void logAppEvent({
        level: "warn",
        event: "schedule_import_parse_failed",
        message: msg,
        metadata: {
          sourceMode,
          recoveryKind: "exception",
        },
      });
    }
  };

  const toggleDraftSelected = (tempId: string): void => {
    setDrafts((prev) =>
      prev.map((d) => (d.tempId === tempId ? { ...d, selected: !d.selected } : d)),
    );
  };

  const uncheckOtherSubgroups = (): void => {
    if (!subgroupFilter.trim()) return;
    setDrafts((prev) =>
      prev.map((d) =>
        matchesSubgroupFilter(d.groupLabel, subgroupFilter) ? d : { ...d, selected: false },
      ),
    );
    onNotify?.(`Aulas exclusivas de outros subgrupos foram desmarcadas.`);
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
  const otherSubgroupSelectedCount =
    importedAllWithoutFilter && subgroupFilter.trim().length > 0
      ? drafts.filter((d) => d.selected && !matchesSubgroupFilter(d.groupLabel, subgroupFilter))
          .length
      : 0;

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

  const destinationSummaryLabel =
    importMode === "existing" && selectedExistingSemester
      ? `${selectedExistingSemester.shortName} (${selectedExistingSemester.code})`
      : `${shortName || "Novo período"} (${code.trim().toUpperCase() || "P7"})`;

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
        <main className="flex-1 px-page-margin pb-[calc(7rem+env(safe-area-inset-bottom,0px))] lg:px-xl flex flex-col gap-md">
          {/* Seletor de origem: Extrair com IA | Recebi de um colega */}
          <div
            role="tablist"
            aria-label="Como deseja importar a grade"
            className="grid grid-cols-2 p-xs bg-surface-subtle border border-outline rounded-md gap-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={sourceMode === "ai"}
              onClick={() => {
                setSourceMode("ai");
                setError(null);
                setParseRecovery(null);
              }}
              className={`relative isolate py-2 px-sm min-h-[40px] rounded-sm font-label text-body-medium inline-flex items-center justify-center gap-xs transition-colors duration-120 ease-out ${
                sourceMode === "ai"
                  ? "text-on-surface"
                  : "text-on-surface-secondary hover:text-on-surface"
              }`}
            >
              {sourceMode === "ai" ? (
                <SlidingPill layoutId="import-schedule-seg-1" className="inset-0 -z-10 rounded-sm bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]" />
              ) : null}
              <Sparkles className="w-3.5 h-3.5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
              <span>Extrair com IA</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sourceMode === "classmate"}
              onClick={() => {
                setSourceMode("classmate");
                setError(null);
                setParseRecovery(null);
              }}
              className={`relative isolate py-2 px-sm min-h-[40px] rounded-sm font-label text-body-medium inline-flex items-center justify-center gap-xs transition-colors duration-120 ease-out ${
                sourceMode === "classmate"
                  ? "text-on-surface"
                  : "text-on-surface-secondary hover:text-on-surface"
              }`}
            >
              {sourceMode === "classmate" ? (
                <SlidingPill layoutId="import-schedule-seg-1" className="inset-0 -z-10 rounded-sm bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]" />
              ) : null}
              <Users className="w-3.5 h-3.5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
              <span>Recebi de um colega</span>
            </button>
          </div>

          {error ? (
            <div
              role="alert"
              className={`px-md py-sm rounded-md flex flex-col gap-sm ${
                parseRecovery?.kind === "filtered_all"
                  ? "bg-warning-container border border-warning/30 text-on-surface"
                  : "bg-error-container text-error"
              }`}
            >
              <p className="font-body text-body-md">{error}</p>
              {parseRecovery?.kind === "filtered_all" ? (
                <button
                  type="button"
                  onClick={() => handleReviewSchedule(true)}
                  className="self-start inline-flex items-center gap-xs px-md py-xs min-h-[38px] rounded-md bg-surface-card border border-outline font-label text-label-md text-primary hover:bg-surface-subtle"
                >
                  Importar todas ({parseRecovery.totalFound}) e filtrar na revisão
                </button>
              ) : null}
              {parseRecovery?.kind === "no_valid_lines" && sourceMode === "ai" ? (
                <button
                  type="button"
                  onClick={() => void handleCopyRepairPrompt()}
                  className="self-start inline-flex items-center gap-xs px-md py-xs min-h-[38px] rounded-md bg-surface-card border border-outline font-label text-label-md text-on-surface hover:bg-surface-subtle"
                >
                  {copiedRepairPrompt ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span>Pedido de correção copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span>Copiar pedido de correção para a IA</span>
                    </>
                  )}
                </button>
              ) : null}
            </div>
          ) : null}

          {/* Destino do Período: compacto quando já existe período, enxuto quando novo */}
          {availableSemesters.length > 0 && !destinationExpanded ? (
            <section
              aria-label="Destino da importação"
              className="bg-surface-card border border-outline rounded-lg px-page-margin py-sm flex items-center justify-between gap-sm"
            >
              <div className="flex flex-col min-w-0">
                <span className="font-label text-label-sm text-on-surface-secondary">
                  Destino da grade
                </span>
                <span className="font-title text-title-md text-on-surface truncate">
                  {destinationSummaryLabel}
                  {importMode === "existing" && replaceExistingClasses ? " · substituir aulas" : ""}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDestinationExpanded(true)}
                className="shrink-0 inline-flex items-center gap-xs px-sm py-xs min-h-[36px] rounded-md bg-surface-subtle border border-outline font-label text-label-md text-primary hover:bg-primary-container"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Alterar</span>
              </button>
            </section>
          ) : (
            <section className="bg-surface-card border border-outline rounded-lg p-page-margin flex flex-col gap-md">
              <div className="flex items-center justify-between gap-sm">
                <h2 className="font-title text-title-md text-on-surface">
                  {availableSemesters.length === 0 ? "Seu período" : "Destino da importação"}
                </h2>
                {availableSemesters.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setDestinationExpanded(false)}
                    className="font-label text-label-md text-primary hover:underline"
                  >
                    Concluir
                  </button>
                ) : null}
              </div>

              {availableSemesters.length > 0 ? (
                <div
                  role="tablist"
                  aria-label="Modo de importação do período"
                  className="grid grid-cols-2 p-xs bg-surface-subtle border border-outline rounded-md gap-xs"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={importMode === "existing"}
                    onClick={() => {
                      setImportMode("existing");
                      setError(null);
                      if (selectedExistingSemester) {
                        setSubgroupFilter(selectedExistingSemester.subgroup);
                      }
                    }}
                    className={`relative isolate py-2 px-md min-h-[40px] rounded-sm font-label text-body-medium transition-colors duration-120 ease-out ${
                      importMode === "existing"
                        ? "text-on-surface"
                        : "text-on-surface-secondary hover:text-on-surface"
                    }`}
                  >
                    {importMode === "existing" ? (
                      <SlidingPill layoutId="import-schedule-seg-2" className="inset-0 -z-10 rounded-sm bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]" />
                    ) : null}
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
                    className={`relative isolate py-2 px-md min-h-[40px] rounded-sm font-label text-body-medium transition-colors duration-120 ease-out ${
                      importMode === "new"
                        ? "text-on-surface"
                        : "text-on-surface-secondary hover:text-on-surface"
                    }`}
                  >
                    {importMode === "new" ? (
                      <SlidingPill layoutId="import-schedule-seg-2" className="inset-0 -z-10 rounded-sm bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]" />
                    ) : null}
                    Criar novo período
                  </button>
                </div>
              ) : null}

              {importMode === "existing" ? (
                <div className="flex flex-col gap-sm">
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
                <div className="flex flex-col gap-sm">
                  <div className="flex flex-col gap-xs">
                    <label htmlFor="imp-sem-name" className="font-label text-label-md text-on-surface">
                      Nome do período
                    </label>
                    <input
                      id="imp-sem-name"
                      type="text"
                      value={semesterName}
                      onChange={(e) => handleSemesterNameChange(e.target.value)}
                      placeholder="Ex.: 7º Período (2027/1)"
                      className="w-full px-md py-sm min-h-[40px] bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setAdvancedNewOpen((v) => !v)}
                    className="self-start inline-flex items-center gap-xs font-label text-label-md text-primary hover:underline"
                  >
                    {advancedNewOpen ? (
                      <ChevronUp className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    )}
                    <span>Opções avançadas ({code.trim().toUpperCase() || "P7"} · Semana A)</span>
                  </button>

                  {advancedNewOpen ? (
                    <div className="pt-xs border-t border-outline flex flex-col gap-sm">
                      <div className="grid grid-cols-2 gap-sm">
                        <div className="flex flex-col gap-xs">
                          <label htmlFor="imp-short" className="font-label text-label-md text-on-surface">
                            Título curto
                          </label>
                          <input
                            id="imp-short"
                            type="text"
                            value={shortName}
                            onChange={(e) => {
                              setShortManuallyEdited(true);
                              setShortName(e.target.value);
                            }}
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
                            onChange={(e) => {
                              setCodeManuallyEdited(true);
                              setCode(e.target.value);
                            }}
                            maxLength={8}
                            className="w-full px-md py-sm min-h-[40px] bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                          />
                        </div>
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

                      {availableSemesters.length > 0 ? (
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
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )}
            </section>
          )}

          {sourceMode === "ai" ? (
            <>
              <button
                type="button"
                onClick={() => setVideoGuideOpen(true)}
                className="w-full bg-surface-card border border-outline rounded-lg px-page-margin py-sm flex items-center justify-between gap-sm text-left hover:bg-surface-subtle transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <div className="flex items-center gap-sm min-w-0">
                  <PlayCircle
                    className="w-5 h-5 text-primary shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="font-body text-body-md text-on-surface truncate">
                    Primeira vez aqui? Ver vídeo passo a passo
                  </span>
                </div>
                <span className="shrink-0 px-sm py-xxs rounded-full bg-primary-container text-primary font-label text-label-sm">
                  Assistir
                </span>
              </button>

              {/* Cartão 1: Subgrupo + Copiar comando (prompt técnico recolhido) */}
              <section className="bg-surface-card border border-outline rounded-lg p-page-margin flex flex-col gap-md">
                <div className="flex items-center justify-between gap-sm">
                  <span className="inline-flex items-center px-sm py-xxs rounded-full bg-primary-container text-primary font-label text-label-sm">
                    Passo 1 · Seu grupo e comando
                  </span>
                </div>

                <div className="flex flex-col gap-xs">
                  <label htmlFor="imp-subgroup-ai" className="font-label text-label-md text-on-surface">
                    Qual é o seu subgrupo na turma?
                  </label>
                  <input
                    id="imp-subgroup-ai"
                    type="text"
                    value={subgroupFilter}
                    onChange={(e) => setSubgroupFilter(e.target.value)}
                    placeholder="Ex.: Subgrupo 3 ou Turma B"
                    className="w-full px-md py-sm min-h-[42px] bg-surface border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                  />
                  <p className="font-label text-label-sm text-on-surface-secondary">
                    O comando já pede para a IA filtrar aulas de <strong>TODOS</strong> e do seu grupo.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyPrompt()}
                  className="w-full inline-flex items-center justify-center gap-xs px-page-margin py-sm min-h-[44px] rounded-md bg-primary text-on-primary font-label text-body-medium hover:opacity-90 transition-opacity"
                >
                  {copiedPrompt ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span>Comando copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span>Copiar comando pronto</span>
                    </>
                  )}
                </button>

                <div>
                  <button
                    type="button"
                    onClick={() => setShowRawPrompt((v) => !v)}
                    className="inline-flex items-center gap-xs font-label text-label-sm text-on-surface-secondary hover:text-on-surface"
                  >
                    {showRawPrompt ? (
                      <ChevronUp className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    )}
                    <span>Ver texto do comando (opcional)</span>
                  </button>

                  {showRawPrompt ? (
                    <pre className="mt-xs w-full max-h-44 overflow-y-auto whitespace-pre-wrap break-words bg-surface border border-outline rounded-md p-md font-body text-label-md text-on-surface-secondary leading-relaxed">
                      {aiPrompt}
                    </pre>
                  ) : null}
                </div>
              </section>

              {/* Cartão 2: Atalhos ChatGPT / Gemini */}
              <section className="bg-surface-card border border-outline rounded-lg p-page-margin flex flex-col gap-md">
                <span className="self-start inline-flex items-center px-sm py-xxs rounded-full bg-primary-container text-primary font-label text-label-sm">
                  Passo 2 · Envie sua grade na IA gratuita
                </span>
                <p className="font-body text-body-md text-on-surface-secondary">
                  Abra o ChatGPT ou o Gemini abaixo, <strong>anexe o print, foto ou PDF</strong> da
                  grade da faculdade, <strong>cole o comando copiado</strong> e envie.
                </p>

                <div className="grid grid-cols-2 gap-sm">
                  <a
                    href="https://chatgpt.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-xs px-md py-sm min-h-[42px] rounded-md bg-surface-subtle border border-outline font-label text-body-medium text-on-surface hover:bg-primary-container hover:text-primary transition-colors"
                  >
                    <span>Abrir ChatGPT</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  </a>
                  <a
                    href="https://gemini.google.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-xs px-md py-sm min-h-[42px] rounded-md bg-surface-subtle border border-outline font-label text-body-medium text-on-surface hover:bg-primary-container hover:text-primary transition-colors"
                  >
                    <span>Abrir Gemini</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  </a>
                </div>
              </section>

              {/* Cartão 3: Colar resposta */}
              <section className="bg-surface-card border border-outline rounded-lg p-page-margin flex flex-col gap-md">
                <div className="flex items-center justify-between gap-sm flex-wrap">
                  <span className="inline-flex items-center px-sm py-xxs rounded-full bg-primary-container text-primary font-label text-label-sm">
                    Passo 3 · Cole a resposta aqui
                  </span>
                  <button
                    type="button"
                    onClick={() => void handlePasteFromClipboard()}
                    className="inline-flex items-center gap-xs px-sm py-xs min-h-[38px] rounded-md bg-primary-container text-primary font-label text-label-md hover:opacity-85"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Colar da área de transferência</span>
                  </button>
                </div>

                <textarea
                  ref={textareaRef}
                  id="imp-text"
                  aria-label="Cole aqui a resposta da IA"
                  rows={5}
                  value={pastedText}
                  onChange={(e) => {
                    setPastedText(e.target.value);
                    if (parseRecovery) setParseRecovery(null);
                  }}
                  placeholder="SEG | 07:00-11:00 | Cirurgia Geral | Prática | SUBGRUPO 3 | CME Aprígio | Quinzenal A | Dr. Silva"
                  className="w-full px-md py-sm bg-surface border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                />

                <div>
                  <button
                    type="button"
                    onClick={() => setShowExampleOutput((v) => !v)}
                    className="inline-flex items-center gap-xs font-label text-label-sm text-on-surface-secondary hover:text-on-surface"
                  >
                    {showExampleOutput ? (
                      <ChevronUp className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    )}
                    <span>Ver exemplo de resposta válida</span>
                  </button>

                  {showExampleOutput ? (
                    <pre className="mt-xs w-full overflow-x-auto whitespace-pre-wrap break-words bg-surface border border-outline rounded-md p-sm font-body text-label-sm text-on-surface-secondary">
                      {sampleExample}
                    </pre>
                  ) : null}
                </div>
              </section>
            </>
          ) : (
            /* Modo Colega */
            <section className="bg-surface-card border border-outline rounded-lg p-page-margin flex flex-col gap-md">
              <div className="flex items-start gap-sm">
                <div className="w-9 h-9 rounded-md bg-primary-container text-primary flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <div className="flex flex-col gap-xs">
                  <h2 className="font-title text-title-md text-on-surface">
                    Colar grade enviada por um colega
                  </h2>
                  <p className="font-body text-body-md text-on-surface-secondary">
                    Se alguém da turma já montou o período, peça para tocar em{" "}
                    <strong>Compartilhar grade</strong> (na aba Grade ou Ajustes) e mandar no
                    WhatsApp. Na revisão seguinte você ajusta as práticas do seu subgrupo.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-xs">
                <label htmlFor="imp-subgroup-mate" className="font-label text-label-md text-on-surface">
                  Seu subgrupo (opcional, para filtrar na revisão)
                </label>
                <input
                  id="imp-subgroup-mate"
                  type="text"
                  value={subgroupFilter}
                  onChange={(e) => setSubgroupFilter(e.target.value)}
                  placeholder="Ex.: Subgrupo 3"
                  className="w-full px-md py-sm min-h-[40px] bg-surface border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-xs">
                <div className="flex items-center justify-between gap-sm flex-wrap">
                  <label htmlFor="imp-text" className="font-label text-label-md text-on-surface">
                    Mensagem recebida do colega
                  </label>
                  <button
                    type="button"
                    onClick={() => void handlePasteFromClipboard()}
                    className="inline-flex items-center gap-xs px-sm py-xs min-h-[38px] rounded-md bg-primary-container text-primary font-label text-label-md hover:opacity-85"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Colar da área de transferência</span>
                  </button>
                </div>
                <textarea
                  ref={textareaRef}
                  id="imp-text"
                  rows={6}
                  value={pastedText}
                  onChange={(e) => {
                    setPastedText(e.target.value);
                    if (parseRecovery) setParseRecovery(null);
                  }}
                  placeholder="# Grade 7º Período (P7) — MedFlow&#10;SEG | 07:00-11:00 | Cirurgia Geral | Prática | SUBGRUPO 3 | CME Aprígio | Quinzenal A | Dr. Silva"
                  className="w-full px-md py-sm bg-surface border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                />
              </div>
            </section>
          )}

          <footer className="fixed bottom-0 left-0 right-0 lg:left-[220px] z-40 bg-surface-card/90 backdrop-blur-md border-t border-outline px-page-margin pt-page-margin pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
            <div className="max-w-[560px] lg:max-w-3xl lg:px-sm mx-auto">
              <button
                type="button"
                onClick={() => handleReviewSchedule(false)}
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
                {importedAllWithoutFilter
                  ? `${drafts.length} horários identificados. Desmarque ou edite práticas que não forem do seu subgrupo.`
                  : `${drafts.length} horários identificados para TODOS e ${subgroupFilter || "Subgrupo 3"}`}
              </p>
            </div>

            {otherSubgroupSelectedCount > 0 ? (
              <div className="bg-surface-card border border-outline rounded-lg p-sm flex items-center justify-between gap-sm flex-wrap">
                <span className="font-body text-body-md text-on-surface-secondary">
                  Há {otherSubgroupSelectedCount}{" "}
                  {otherSubgroupSelectedCount === 1
                    ? "aula marcada de outro subgrupo"
                    : "aulas marcadas de outros subgrupos"}
                  .
                </span>
                <button
                  type="button"
                  onClick={uncheckOtherSubgroups}
                  className="px-sm py-xs min-h-[36px] rounded-md bg-primary-container text-primary font-label text-label-sm hover:opacity-85"
                >
                  Desmarcar outros subgrupos ({otherSubgroupSelectedCount})
                </button>
              </div>
            ) : null}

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

      <ImportVideoGuideModal open={videoGuideOpen} onClose={handleCloseVideoGuide} />
    </div>
  );
}
