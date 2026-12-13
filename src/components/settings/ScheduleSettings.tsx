import type { User } from "@supabase/supabase-js";
import { ChevronRight, Plus, ScanLine, Share2 } from "lucide-react";
import { formatDayMonthNumeric } from "../../lib/dateUtils";
import type { PracticeLocation, Semester } from "../../types/domain";
import { FOCUS_RING, SETTINGS_CARD, SettingsGroup } from "./SettingsPrimitives";

interface ScheduleSettingsProps {
  user: User | null;
  semesters: Semester[];
  locations: PracticeLocation[];
  onStartImport: () => void;
  onShareSchedule?: () => Promise<void>;
  canShareSchedule: boolean;
  onOpenSemesterModal: (semester: Semester | null) => void;
  onOpenLocationModal: (location: PracticeLocation | null) => void;
}

const ADD_ROW = `w-full px-page-margin py-md flex items-center gap-sm text-primary font-label text-body-medium transition-colors duration-120 ease-out hover:bg-surface-subtle ${FOCUS_RING}`;

function SemesterStatusBadge({ semester }: { semester: Semester }) {
  const label = semester.isActive ? "Ativo" : semester.isArchived ? "Arquivado" : "Inativo";
  return (
    <span
      className={`inline-flex items-center px-sm py-xs rounded-full font-label text-label-sm shrink-0 ${
        semester.isActive
          ? "bg-practice-container text-on-practice-container"
          : "bg-surface-subtle text-on-surface-secondary"
      }`}
    >
      {label}
    </span>
  );
}

export function ScheduleSettings({
  user,
  semesters,
  locations,
  onStartImport,
  onShareSchedule,
  canShareSchedule,
  onOpenSemesterModal,
  onOpenLocationModal,
}: ScheduleSettingsProps) {
  return (
    <div className="flex flex-col gap-lg">
      <SettingsGroup>
        <article
          className={`${SETTINGS_CARD} border-primary/40 p-page-margin flex items-start gap-md`}
        >
          <div className="w-10 h-10 rounded-md bg-primary-container text-primary flex items-center justify-center shrink-0">
            <ScanLine className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-xs min-w-0">
            <div className="flex items-center gap-xs flex-wrap">
              <span className="font-title text-title-md text-on-surface text-balance">
                Importar grade com IA
              </span>
              {!user ? (
                <span className="px-xs py-[2px] rounded-full bg-primary-container text-primary font-label text-[11px]">
                  Requer conta gratuita
                </span>
              ) : null}
            </div>
            <p className="font-body text-body-md text-on-surface-secondary text-pretty">
              Extraia sua grade via ChatGPT ou Gemini em 3 passos ou cole a grade compartilhada por
              um colega.
            </p>
            <div className="pt-xs flex flex-wrap items-center gap-sm">
              <button
                type="button"
                onClick={onStartImport}
                className={`inline-flex items-center justify-center px-page-margin py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 active:opacity-80 ${FOCUS_RING}`}
              >
                {user ? "Abrir importador" : "Entrar e importar grade"}
              </button>
              {canShareSchedule && onShareSchedule ? (
                <button
                  type="button"
                  onClick={() => void onShareSchedule()}
                  className={`inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-surface-subtle text-primary border border-outline rounded-md font-label text-body-medium transition-colors duration-120 ease-out hover:bg-primary-container ${FOCUS_RING}`}
                >
                  <Share2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>Compartilhar grade</span>
                </button>
              ) : null}
            </div>
          </div>
        </article>
      </SettingsGroup>

      <SettingsGroup title="Períodos">
        <div className={`${SETTINGS_CARD} divide-y divide-outline overflow-hidden`}>
          {semesters.map((sem) => (
            <button
              key={sem.id}
              type="button"
              onClick={() => onOpenSemesterModal(sem)}
              className={`w-full text-left px-page-margin py-md flex flex-col gap-xs transition-colors duration-120 ease-out hover:bg-surface-subtle ${FOCUS_RING}`}
            >
              <div className="w-full flex items-center justify-between gap-sm">
                <span className="font-body text-body-medium text-on-surface tabular-nums">
                  {sem.name}
                </span>
                <SemesterStatusBadge semester={sem} />
              </div>
              <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                {sem.isArchived
                  ? "Apenas leitura · Toque para reativar ou editar"
                  : `${sem.subgroup} · Semana A iniciada em ${formatDayMonthNumeric(sem.weekAStartDate)}`}
              </span>
            </button>
          ))}
          <button type="button" onClick={() => onOpenSemesterModal(null)} className={ADD_ROW}>
            <Plus className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Criar novo período</span>
          </button>
        </div>
      </SettingsGroup>

      <SettingsGroup
        title="Locais de prática"
        description="Endereço para o Maps e o checklist padrão de cada local."
      >
        <div className={`${SETTINGS_CARD} divide-y divide-outline overflow-hidden`}>
          {locations.map((loc) => (
            <button
              key={loc.id}
              type="button"
              onClick={() => onOpenLocationModal(loc)}
              className={`w-full text-left px-page-margin py-md flex items-center justify-between gap-sm transition-colors duration-120 ease-out hover:bg-surface-subtle ${FOCUS_RING}`}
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
          <button type="button" onClick={() => onOpenLocationModal(null)} className={ADD_ROW}>
            <Plus className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Novo local</span>
          </button>
        </div>
      </SettingsGroup>
    </div>
  );
}
