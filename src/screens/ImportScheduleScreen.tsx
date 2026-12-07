import { useState, type ChangeEvent } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  FileUp,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { getWeekdayShortLabel, toDateKey } from "../lib/dateUtils";
import { formatErrorMessage } from "../lib/errorUtils";
import {
  buildSampleExtractedClasses,
  extractScheduleWithGemini,
  parseScheduleFromTextOrJson,
} from "../lib/scheduleImporter";
import {
  detectedClassDraftSchema,
  semesterInputSchema,
  type ClassFrequency,
  type ClassType,
  type DayOfWeek,
  type DetectedClassDraft,
} from "../types/domain";

interface ImportScheduleScreenProps {
  geminiApiKey: string;
  onClose: () => void;
  onConfirmImport: (payload: {
    semesterName: string;
    shortName: string;
    code: string;
    subgroup: string;
    weekAStartDate: string;
    archivePrevious: boolean;
    drafts: DetectedClassDraft[];
  }) => Promise<void>;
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

export function ImportScheduleScreen({
  geminiApiKey,
  onClose,
  onConfirmImport,
}: ImportScheduleScreenProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [semesterName, setSemesterName] = useState("7º Período (2027/1)");
  const [shortName, setShortName] = useState("7º Período");
  const [code, setCode] = useState("P7");
  const [subgroupFilter, setSubgroupFilter] = useState("Subgrupo 3");
  const [weekAStartDate, setWeekAStartDate] = useState(toDateKey(new Date()));
  const [archivePrevious, setArchivePrevious] = useState(true);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pastedText, setPastedText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  const [drafts, setDrafts] = useState<DetectedClassDraft[]>([]);
  const [editingTempId, setEditingTempId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    setError(null);
  };

  const handleExtract = async (): Promise<void> => {
    setError(null);
    setInfoNotice(null);

    try {
      semesterInputSchema.parse({
        name: semesterName,
        shortName,
        code: code.trim().toUpperCase(),
        subgroup: subgroupFilter,
        weekAStartDate,
      });
    } catch (err) {
      setError(formatErrorMessage(err, "Verifique os dados do período."));
      return;
    }

    if (!selectedFile && pastedText.trim().length === 0) {
      setError("Envie uma imagem/PDF da grade ou cole as linhas de horários abaixo.");
      return;
    }

    setLoading(true);
    try {
      let extracted: DetectedClassDraft[] = [];

      if (pastedText.trim().length > 0) {
        extracted = parseScheduleFromTextOrJson(pastedText, subgroupFilter);
        if (extracted.length === 0) {
          throw new Error(
            "Não foi possível identificar horários no texto. Verifique o formato (ex.: SEG | 08:00-12:00 | Disciplina | Prática | SUBGRUPO 3 | Local | Semanal).",
          );
        }
      } else if (selectedFile && geminiApiKey.trim().length > 0) {
        extracted = await extractScheduleWithGemini(selectedFile, subgroupFilter, geminiApiKey);
      } else if (selectedFile) {
        extracted = buildSampleExtractedClasses(subgroupFilter);
        setInfoNotice(
          "Modo demonstração local: adicione uma chave Gemini em Ajustes para leitura automática da imagem/PDF.",
        );
      }

      setDrafts(extracted);
      setStep(2);
    } catch (err) {
      setError(formatErrorMessage(err, "Erro ao processar a grade."));
    } finally {
      setLoading(false);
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
    try {
      semesterInputSchema.parse({
        name: semesterName,
        shortName,
        code: code.trim().toUpperCase(),
        subgroup: subgroupFilter,
        weekAStartDate,
      });
      for (const draft of drafts.filter((d) => d.selected)) {
        detectedClassDraftSchema.parse(draft);
      }
    } catch (err) {
      setError(formatErrorMessage(err, "Verifique os dados das aulas selecionadas."));
      return;
    }

    setSubmitting(true);
    try {
      await onConfirmImport({
        semesterName,
        shortName,
        code,
        subgroup: subgroupFilter,
        weekAStartDate,
        archivePrevious,
        drafts,
      });
    } catch (err) {
      setError(formatErrorMessage(err, "Falha ao importar período."));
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
            <h2 className="font-title text-title-md text-on-surface">Dados do novo período</h2>

            <div className="flex flex-col gap-xs">
              <label htmlFor="imp-sem-name" className="font-label text-label-md text-on-surface">
                Nome do período
              </label>
              <input
                id="imp-sem-name"
                type="text"
                value={semesterName}
                onChange={(e) => setSemesterName(e.target.value)}
                className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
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
                  className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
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
                  className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-sm">
              <div className="flex flex-col gap-xs">
                <label htmlFor="imp-subgroup" className="font-label text-label-md text-on-surface">
                  Filtro de subgrupo
                </label>
                <input
                  id="imp-subgroup"
                  type="text"
                  value={subgroupFilter}
                  onChange={(e) => setSubgroupFilter(e.target.value)}
                  placeholder="Ex.: Subgrupo 3"
                  className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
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
                  className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-sm cursor-pointer">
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
          </section>

          <section className="bg-surface-card border border-outline rounded-lg p-page-margin flex flex-col gap-md">
            <h2 className="font-title text-title-md text-on-surface">Arquivo da grade</h2>

            <label
              htmlFor="imp-file"
              className="border border-dashed border-outline-dashed bg-surface rounded-lg p-lg flex flex-col items-center justify-center gap-sm cursor-pointer hover:bg-surface-subtle transition-colors duration-120 ease-out"
            >
              <FileUp className="w-6 h-6 text-primary" strokeWidth={1.75} aria-hidden="true" />
              <span className="font-body text-body-medium text-on-surface text-center">
                {selectedFile
                  ? selectedFile.name
                  : "Selecionar foto, print ou PDF da grade"}
              </span>
              <span className="font-label text-label-sm text-on-surface-secondary">
                PNG, JPG, WEBP ou PDF
              </span>
              <input
                id="imp-file"
                type="file"
                accept="image/*,application/pdf"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            <div className="flex flex-col gap-xs">
              <label htmlFor="imp-text" className="font-label text-label-md text-on-surface">
                Ou cole texto estruturado (opcional)
              </label>
              <textarea
                id="imp-text"
                rows={4}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="SEG | 07:00-11:00 | Cirurgia Geral | Prática | SUBGRUPO 3/4 | CME Aprígio | Quinzenal"
                className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
          </section>

          <footer className="fixed bottom-0 left-0 right-0 lg:left-[220px] z-40 bg-surface-card/90 backdrop-blur-md border-t border-outline px-page-margin pt-page-margin pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
            <div className="max-w-[560px] lg:max-w-3xl lg:px-sm mx-auto">
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleExtract()}
                className="w-full inline-flex items-center justify-center px-page-margin py-md bg-primary text-on-primary rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 disabled:opacity-45"
              >
                {loading ? "Analisando horários..." : "Extrair horários da grade"}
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

            {infoNotice ? (
              <p className="px-md py-sm rounded-md bg-warning-container text-warning font-body text-body-md">
                {infoNotice}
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
              <p className="font-body text-body-medium text-on-practice-container italic tabular-nums text-pretty">
                {drafts.length} horários encontrados para TODOS e {subgroupFilter || "Subgrupo 3"}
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
                  const isEditing = editingTempId === draft.tempId;
                  const hasInvalidTime = draft.endTime <= draft.startTime;

                  return (
                    <article
                      key={draft.tempId}
                      className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-md flex flex-col gap-sm"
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
                          <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                            {getWeekdayShortLabel(draft.dayOfWeek)} • {draft.startTime} –{" "}
                            {draft.endTime}
                          </span>
                          <h3 className="font-title text-title-md text-on-surface truncate">
                            {draft.subjectName}
                            {isPractice && draft.locationName ? ` · ${draft.locationName}` : ""}
                          </h3>
                          <div className="pt-xs">
                            <button
                              type="button"
                              aria-label={`Alternar frequência de ${draft.subjectName} (atual: ${FREQ_LABEL[draft.frequency]})`}
                              onClick={() => cycleDraftFrequency(draft.tempId)}
                              className={`inline-flex items-center gap-xs px-sm py-2 min-h-[40px] rounded-full font-label text-label-sm transition-opacity duration-120 ease-out hover:opacity-85 ${
                                isPractice
                                  ? "bg-practice-container text-on-practice-container"
                                  : "bg-theory-container text-theory"
                              }`}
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
                              updateDraftField(draft.tempId, "locationName", e.target.value)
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
                className="w-full inline-flex items-center justify-center px-page-margin py-md bg-primary text-on-primary rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 disabled:opacity-45"
              >
                {submitting ? "Criando período..." : `Confirmar e criar ${shortName}`}
              </button>
            </div>
          </footer>
        </>
      )}
    </div>
  );
}
