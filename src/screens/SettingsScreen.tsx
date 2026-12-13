import { useState } from "react";
import type { User } from "@supabase/supabase-js";
import {
  ArrowLeft,
  ChevronRight,
  Cloud,
  Compass,
  Download,
  ListChecks,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  ScanLine,
  Share2,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import type { CloudSyncState } from "../lib/cloudSync";
import { formatDayMonthNumeric } from "../lib/dateUtils";
import { formatErrorMessage } from "../lib/errorUtils";
import type { ThemePreference } from "../lib/theme";
import type { PracticeLocation, Semester } from "../types/domain";

import { SlidingPill } from "../components/MotionPrimitives";
import { RemindersSettingsSection } from "../components/RemindersSettingsSection";
import type { ReminderPrefs } from "../lib/notificationSupport";
interface SettingsScreenProps {
  semesters: Semester[];
  locations: PracticeLocation[];
  user: User | null;
  syncState: CloudSyncState;
  onOpenAuth: () => void;
  onOpenOnboarding: () => void;
  onSyncNow: () => Promise<void>;
  onBack: () => void;
  onStartImport: () => void;
  onShareSchedule?: () => Promise<void>;
  canShareSchedule?: boolean;
  themePreference?: ThemePreference;
  onChangeThemePreference?: (pref: ThemePreference) => void;
  onOpenSemesterModal: (semester: Semester | null) => void;
  onOpenLocationModal: (location: PracticeLocation | null) => void;
  onClearAllData: () => Promise<void>;
  onNotify?: (message: string, kind?: "success" | "error") => void;
  reminderPrefs?: ReminderPrefs;
  onChangeReminderPrefs?: (next: ReminderPrefs) => void;
  pendingReviewsCount?: number;
  /** Downloads a JSON backup of every local table. */
  onExportBackup?: () => Promise<void>;
  /** Shown only when the "Primeiros passos" card was dismissed and can return. */
  onShowGettingStarted?: () => void;
}

export function SettingsScreen({
  semesters,
  locations,
  user,
  syncState,
  onOpenAuth,
  onOpenOnboarding,
  onSyncNow,
  onBack,
  onStartImport,
  onShareSchedule,
  canShareSchedule = false,
  themePreference = "system",
  onChangeThemePreference,
  onOpenSemesterModal,
  onOpenLocationModal,
  onClearAllData,
  onNotify,
  reminderPrefs,
  onChangeReminderPrefs,
  pendingReviewsCount = 0,
  onExportBackup,
  onShowGettingStarted,
}: SettingsScreenProps) {
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    message: string;
  } | null>(null);
  const [busyAction, setBusyAction] = useState<"sync" | "clear" | "export" | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const runAction = async (
    kind: "sync" | "clear" | "export",
    task: () => Promise<void>,
    successMessage: string,
  ): Promise<void> => {
    setBusyAction(kind);
    try {
      await task();
      if (onNotify) {
        onNotify(successMessage, "success");
      } else {
        setFeedback({ kind: "success", message: successMessage });
      }
    } catch (err) {
      const errorMessage = formatErrorMessage(err, "Erro ao executar ação.");
      if (onNotify) {
        onNotify(errorMessage, "error");
      } else {
        setFeedback({ kind: "error", message: errorMessage });
      }
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-surface lg:max-w-3xl lg:mx-auto lg:w-full">
      <header className="px-page-margin pt-xl pb-md lg:px-xl flex items-center gap-md">
        <button
          type="button"
          onClick={onBack}
          aria-label="Voltar"
          className="inline-flex items-center justify-center w-10 h-10 lg:w-9 lg:h-9 bg-surface-card text-on-surface-secondary border border-outline rounded-md shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors duration-120 ease-out hover:bg-surface-subtle hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
        <h1 className="font-headline text-headline-lg text-on-surface">Ajustes e Gestão</h1>
      </header>

      <main className="flex-1 px-page-margin pb-[calc(6rem+env(safe-area-inset-bottom,0px))] lg:px-xl lg:pb-xl flex flex-col gap-lg">

        {/* Seção: Conta e Sincronização na Nuvem */}
        <section aria-labelledby="section-cloud-sync" className="flex flex-col gap-sm">
          <h2 id="section-cloud-sync" className="font-title text-title-md text-on-surface">
            Conta e Sincronização na Nuvem
          </h2>

          <div className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-page-margin flex items-center justify-between gap-md">
            <div className="flex items-center gap-md min-w-0">
              <div className="w-10 h-10 rounded-md bg-primary-container text-primary flex items-center justify-center shrink-0">
                <Cloud className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-xs min-w-0">
                <h3 className="font-title text-title-md text-on-surface truncate">
                  {user ? user.email : "Modo local (sem conta)"}
                </h3>
                <p className="font-body text-body-md text-on-surface-secondary">
                  {user
                    ? syncState.status === "syncing"
                      ? "Sincronizando dados..."
                      : syncState.status === "error"
                        ? syncState.errorMessage || "Erro de sincronização"
                        : "Sincronizado entre celular e iPad"
                    : "Entre para salvar na nuvem e usar em vários aparelhos"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-xs shrink-0">
              {user ? (
                <button
                  type="button"
                  disabled={busyAction !== null || syncState.status === "syncing"}
                  onClick={() =>
                    void runAction("sync", onSyncNow, "Sincronização concluída.")
                  }
                  aria-label="Sincronizar agora"
                  className="inline-flex items-center justify-center w-10 h-10 lg:w-9 lg:h-9 bg-surface-card text-on-surface-secondary border border-outline rounded-md hover:bg-surface-subtle hover:text-on-surface disabled:opacity-45"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${syncState.status === "syncing" || busyAction === "sync" ? "animate-spin text-primary" : ""}`}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </button>
              ) : null}
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-md py-xs bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90"
              >
                {user ? "Gerenciar" : "Entrar"}
              </button>
            </div>
          </div>
        </section>

        {/* Card em Destaque: Importar Nova Grade */}
        <section aria-labelledby="section-import">
          <h2 id="section-import" className="sr-only">
            Importar Nova Grade
          </h2>
          <article className="bg-surface-card border border-primary/40 rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-page-margin flex items-start justify-between gap-md">
            <div className="flex items-start gap-md flex-1">
              <div className="w-10 h-10 rounded-md bg-primary-container text-primary flex items-center justify-center shrink-0">
                <ScanLine className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-xs">
                <div className="flex items-center gap-xs flex-wrap">
                  <h3 className="font-title text-title-md text-on-surface text-balance">
                    Importar grade com IA
                  </h3>
                  {!user ? (
                    <span className="px-xs py-[2px] rounded-full bg-primary-container text-primary font-label text-[11px]">
                      Requer conta gratuita
                    </span>
                  ) : null}
                </div>
                <p className="font-body text-body-md text-on-surface-secondary text-pretty">
                  Extraia sua grade via ChatGPT ou Gemini em 3 passos ou cole a grade compartilhada por um colega
                </p>
                <div className="pt-xs flex flex-wrap items-center gap-sm">
                  <button
                    type="button"
                    onClick={onStartImport}
                    className="inline-flex items-center justify-center px-page-margin py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 active:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    {user ? "Abrir importador" : "Entrar e importar grade"}
                  </button>
                  {canShareSchedule && onShareSchedule ? (
                    <button
                      type="button"
                      onClick={() => void onShareSchedule()}
                      className="inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-surface-subtle text-primary border border-outline rounded-md font-label text-body-medium transition-colors duration-120 ease-out hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <Share2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span>Compartilhar grade</span>
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </article>
        </section>

        {reminderPrefs && onChangeReminderPrefs ? (
          <RemindersSettingsSection
            prefs={reminderPrefs}
            onChangePrefs={onChangeReminderPrefs}
            pendingReviewsCount={pendingReviewsCount}
            userId={user?.id ?? null}
            onOpenAuth={onOpenAuth}
            onNotify={onNotify}
          />
        ) : null}

        {/* Seção: Períodos Acadêmicos */}
        <section aria-labelledby="section-periods" className="flex flex-col gap-sm">
          <h2 id="section-periods" className="font-title text-title-md text-on-surface">
            Períodos Acadêmicos
          </h2>

          <div className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] divide-y divide-outline overflow-hidden">
            {semesters.map((sem) => (
              <button
                key={sem.id}
                type="button"
                onClick={() => onOpenSemesterModal(sem)}
                className="w-full text-left p-page-margin flex flex-col gap-xs transition-colors duration-120 ease-out hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <div className="w-full flex items-center justify-between gap-sm">
                  <h3 className="font-title text-title-md text-on-surface tabular-nums">
                    {sem.name}
                  </h3>
                  {sem.isActive ? (
                    <span
                      role="status"
                      className="inline-flex items-center px-sm py-xs rounded-full bg-practice-container text-on-practice-container font-label text-label-sm"
                    >
                      Ativo
                    </span>
                  ) : sem.isArchived ? (
                    <span
                      role="status"
                      className="inline-flex items-center px-sm py-xs rounded-full bg-surface-subtle text-on-surface-secondary font-label text-label-sm"
                    >
                      Arquivado
                    </span>
                  ) : (
                    <span
                      role="status"
                      className="inline-flex items-center px-sm py-xs rounded-full bg-surface-subtle text-on-surface-secondary font-label text-label-sm"
                    >
                      Inativo
                    </span>
                  )}
                </div>
                <p className="font-body text-body-md text-on-surface-secondary tabular-nums">
                  {sem.isArchived
                    ? "Apenas leitura · Toque para reativar ou editar"
                    : `${sem.subgroup} • Semana A iniciada em ${formatDayMonthNumeric(sem.weekAStartDate)}`}
                </p>
              </button>
            ))}

            <button
              type="button"
              onClick={() => onOpenSemesterModal(null)}
              className="w-full px-page-margin py-md flex items-center gap-sm text-primary font-label text-body-medium transition-colors duration-120 ease-out hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Plus className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Criar novo período</span>
            </button>
          </div>
        </section>

        {/* Seção: Locais de Prática e Checklists */}
        <section aria-labelledby="section-locations" className="flex flex-col gap-sm">
          <h2 id="section-locations" className="font-title text-title-md text-on-surface">
            Locais de Prática e Checklists
          </h2>

          <div className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] divide-y divide-outline overflow-hidden">
            {locations.map((loc) => (
              <button
                key={loc.id}
                type="button"
                onClick={() => onOpenLocationModal(loc)}
                className="w-full text-left px-page-margin py-md flex items-center justify-between gap-sm transition-colors duration-120 ease-out hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <div className="flex flex-col min-w-0">
                  <span className="font-body text-body-medium text-on-surface truncate">
                    {loc.name}
                  </span>
                  <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                    {loc.defaultChecklist.length}{" "}
                    {loc.defaultChecklist.length === 1 ? "item padrão" : "itens padrão"}
                  </span>
                </div>
                <ChevronRight
                  className="w-4 h-4 text-on-surface-secondary shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
            ))}

            <button
              type="button"
              onClick={() => onOpenLocationModal(null)}
              className="w-full px-page-margin py-md flex items-center gap-sm text-primary font-label text-body-medium transition-colors duration-120 ease-out hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Plus className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Novo local</span>
            </button>
          </div>
        </section>

        {/* Tutorial de Boas-Vindas */}
        <section aria-labelledby="section-onboarding" className="flex flex-col gap-sm">
          <h2 id="section-onboarding" className="font-title text-title-md text-on-surface">
            Ajuda e Tour
          </h2>

          <button
            type="button"
            onClick={onOpenOnboarding}
            className="w-full text-left bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] px-page-margin py-md flex items-center justify-between gap-sm transition-colors duration-120 ease-out hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <div className="flex items-center gap-md">
              <div className="w-9 h-9 rounded-md bg-primary-container text-primary flex items-center justify-center shrink-0">
                <Compass className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="flex flex-col">
                <span className="font-body text-body-medium text-on-surface">
                  Ver tutorial de boas-vindas
                </span>
                <span className="font-label text-label-sm text-on-surface-secondary">
                  Tour rápido pelas abas e pela revisão em etapas
                </span>
              </div>
            </div>
            <ChevronRight
              className="w-4 h-4 text-on-surface-secondary shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>

          {onShowGettingStarted ? (
            <button
              type="button"
              onClick={onShowGettingStarted}
              className="w-full text-left bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] px-page-margin py-md flex items-center justify-between gap-sm transition-colors duration-120 ease-out hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <div className="flex items-center gap-md">
                <div className="w-9 h-9 rounded-md bg-primary-container text-primary flex items-center justify-center shrink-0">
                  <ListChecks className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <div className="flex flex-col">
                  <span className="font-body text-body-medium text-on-surface">
                    Mostrar primeiros passos
                  </span>
                  <span className="font-label text-label-sm text-on-surface-secondary">
                    Volta o checklist de configuração na tela Hoje
                  </span>
                </div>
              </div>
              <ChevronRight
                className="w-4 h-4 text-on-surface-secondary shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </button>
          ) : null}
        </section>

        {/* Seção: Aparência */}
        {onChangeThemePreference ? (
          <section aria-labelledby="section-appearance" className="flex flex-col gap-sm">
            <h2 id="section-appearance" className="font-title text-title-md text-on-surface">
              Aparência
            </h2>

            <div className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-md flex flex-col gap-sm">
              <div
                role="radiogroup"
                aria-label="Selecionar tema de exibição"
                className="grid grid-cols-3 p-xs bg-surface-subtle border border-outline rounded-md gap-xs"
              >
                {(
                  [
                    { id: "light", label: "Claro", Icon: Sun },
                    { id: "dark", label: "Escuro", Icon: Moon },
                    { id: "system", label: "Sistema", Icon: Monitor },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const selected = themePreference === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => onChangeThemePreference(id)}
                      className={`relative isolate py-2 px-sm min-h-[40px] rounded-sm font-label text-body-medium inline-flex items-center justify-center gap-xs transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                        selected
                          ? "text-on-surface"
                          : "text-on-surface-secondary hover:text-on-surface"
                      }`}
                    >
                      {selected ? (
                        <SlidingPill layoutId="settings-seg-1" className="inset-0 -z-10 rounded-sm bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]" />
                      ) : null}
                      <Icon className="w-4 h-4 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        ) : null}

        {/* Seção: Seus dados */}
        {onExportBackup ? (
          <section aria-labelledby="section-data" className="flex flex-col gap-sm">
            <h2 id="section-data" className="font-title text-title-md text-on-surface">
              Seus dados
            </h2>

            <div className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-page-margin flex flex-col gap-md">
              <div className="flex flex-col gap-xs">
                <h3 className="font-title text-title-md text-on-surface">Exportar backup</h3>
                <p className="font-body text-body-md text-on-surface-secondary text-pretty">
                  Baixa um arquivo JSON com períodos, aulas, provas, temas, revisões e anotações
                  deste aparelho. Guarde uma cópia, principalmente se você usa o app sem conta.
                </p>
              </div>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  void runAction("export", onExportBackup, "Backup exportado.")
                }
                className="w-full sm:w-auto sm:self-start inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-surface-card text-on-surface border border-outline rounded-md font-label text-body-medium transition-colors duration-120 ease-out hover:bg-surface-subtle disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Download className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>{busyAction === "export" ? "Exportando…" : "Exportar backup (JSON)"}</span>
              </button>
            </div>
          </section>
        ) : null}

        {/* Seção: Resetar Conta */}
        <section aria-labelledby="section-reset-account" className="flex flex-col gap-sm">
          <h2 id="section-reset-account" className="font-title text-title-md text-on-surface">
            Resetar conta
          </h2>

          <div className="bg-surface-card border border-error/25 rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-page-margin flex flex-col gap-md">
            <div className="flex flex-col gap-xs">
              <h3 className="font-title text-title-md text-on-surface">
                Apagar todos os dados e recomeçar do zero
              </h3>
              <p className="font-body text-body-md text-on-surface-secondary">
                Use esta opção apenas se quiser resetar sua conta. Todos os períodos, aulas,
                provas, revisões e anotações salvos neste aparelho e na nuvem serão removidos
                permanentemente.
              </p>
            </div>

            {!confirmClearAll ? (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setConfirmClearAll(true)}
                className="w-full inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-error-container text-error border border-error/25 rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
              >
                <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Resetar dados da conta</span>
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-sm">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => setConfirmClearAll(false)}
                  className="inline-flex items-center justify-center px-md py-sm min-h-[40px] bg-surface-card border border-outline rounded-md font-label text-body-medium text-on-surface hover:bg-surface-subtle disabled:opacity-45"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    void runAction(
                      "clear",
                      async () => {
                        await onClearAllData();
                        setConfirmClearAll(false);
                      },
                      "Conta resetada. Todos os dados foram apagados.",
                    )
                  }
                  className="inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-error text-on-error rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>{busyAction === "clear" ? "Resetando..." : "Confirmar reset da conta"}</span>
                </button>
              </div>
            )}
          </div>
        </section>
      </main>

      {feedback ? (
        <div
          role={feedback.kind === "error" ? "alert" : "status"}
          className={`fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] left-4 right-4 lg:left-[244px] lg:right-6 z-40 max-w-2xl mx-auto rounded-lg border px-md py-sm shadow-[0_8px_24px_rgba(15,23,42,0.12)] flex items-center justify-between gap-sm ${
            feedback.kind === "error"
              ? "bg-error-container border-error/30 text-error"
              : "bg-practice-container border-practice/30 text-on-practice-container"
          }`}
        >
          <span className="font-body text-body-medium">{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Fechar aviso"
            className="inline-flex items-center justify-center w-8 h-8 rounded-md hover:bg-surface-card/60 shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
