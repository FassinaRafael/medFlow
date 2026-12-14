import { useCallback, useState } from "react";
import type { User } from "@supabase/supabase-js";
import {
  Activity,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  ChevronDown,
  Cloud,
  LogIn,
  Search,
  Settings,
  Stethoscope,
} from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useDismissable } from "../hooks/useDismissable";
import { FADE, FADE_EXIT, SPRING_SNAPPY } from "../lib/motion";
import { SlidingPill } from "./MotionPrimitives";
import type { CloudSyncState } from "../lib/cloudSync";
import type { AppOverlayView, AppTab, Semester, WeekParity } from "../types/domain";

interface SidebarNavProps {
  semesters: Semester[];
  selectedSemester: Semester | undefined;
  onSelectSemester: (semesterId: string) => void;
  activeTab: AppTab;
  overlay: AppOverlayView;
  onSelectTab: (tab: AppTab) => void;
  onOpenSettings: () => void;
  onOpenAuth: () => void;
  onOpenSearch?: () => void;
  user: User | null;
  syncState: CloudSyncState;
  weekParity: WeekParity;
  onToggleWeekParity: () => void;
  pendingReviewsCount: number;
  /** Today's practice ended and wasn't registered yet. */
  practiceAttention?: boolean;
}

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  Icon: typeof CalendarCheck;
}> = [
  { id: "hoje", label: "Hoje", Icon: CalendarCheck },
  { id: "grade", label: "Grade", Icon: CalendarDays },
  { id: "estudos", label: "Estudos", Icon: BookOpen },
  { id: "pratica", label: "Prática", Icon: Stethoscope },
];

export function SidebarNav({
  semesters,
  selectedSemester,
  onSelectSemester,
  activeTab,
  overlay,
  onSelectTab,
  onOpenSettings,
  onOpenAuth,
  onOpenSearch,
  user,
  syncState,
  weekParity,
  onToggleWeekParity,
  pendingReviewsCount,
  practiceAttention = false,
}: SidebarNavProps) {
  const [semesterMenuOpen, setSemesterMenuOpen] = useState(false);
  const closeSemesterMenu = useCallback(() => setSemesterMenuOpen(false), []);
  const semesterMenuRef = useDismissable<HTMLDivElement>(semesterMenuOpen, closeSemesterMenu);
  const isSettingsActive = overlay === "settings" || overlay === "import";
  const isApplePlatform =
    typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
  const searchShortcutLabel = isApplePlatform ? "⌘K" : "Ctrl K";

  return (
    <aside
      aria-label="Navegação lateral"
      className="hidden lg:flex w-[220px] shrink-0 sticky top-0 h-screen bg-surface-card border-r border-outline p-page-margin flex-col justify-between z-30"
    >
      <div className="flex flex-col gap-xl">
        {/* Topo: Logo + Seletor de Período */}
        <div ref={semesterMenuRef} className="flex flex-col gap-md relative">
          <div className="flex items-center gap-sm">
            <div className="w-7 h-7 rounded-md bg-primary text-on-primary flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <span className="font-title text-title-md text-on-surface">MedFlow</span>
          </div>

          <button
            type="button"
            onClick={() => setSemesterMenuOpen((o) => !o)}
            aria-label="Selecionar período acadêmico"
            aria-expanded={semesterMenuOpen}
            className="w-full flex items-center justify-between px-md py-sm bg-surface border border-outline rounded-md text-on-surface font-label text-body-medium transition-colors duration-120 ease-out hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span className="truncate">{selectedSemester?.shortName ?? "Selecionar"}</span>
            <m.span
              className="shrink-0 flex"
              animate={{ rotate: semesterMenuOpen ? 180 : 0 }}
              transition={SPRING_SNAPPY}
            >
              <ChevronDown
                className="w-4 h-4 text-on-surface-secondary"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </m.span>
          </button>

          <AnimatePresence>
          {semesterMenuOpen ? (
            <m.div
              role="menu"
              initial={{ opacity: 0, scale: 0.97, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0, transition: FADE }}
              exit={{ opacity: 0, scale: 0.98, y: -4, transition: FADE_EXIT }}
              style={{ transformOrigin: "top center" }}
              className="absolute left-0 top-[78px] z-40 w-full bg-surface-card border border-outline rounded-lg shadow-[0_8px_24px_rgba(15,23,42,0.12)] py-xs"
            >
              {semesters.map((sem) => (
                <button
                  key={sem.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onSelectSemester(sem.id);
                    setSemesterMenuOpen(false);
                  }}
                  className={`w-full text-left px-md py-sm flex items-center justify-between gap-xs font-body text-body-md hover:bg-surface-subtle ${
                    sem.id === selectedSemester?.id ? "text-primary font-medium" : "text-on-surface"
                  }`}
                >
                  <span className="truncate">{sem.shortName}</span>
                  {sem.isArchived ? (
                    <span className="font-label text-label-sm text-on-surface-muted">Arquivo</span>
                  ) : sem.isActive ? (
                    <span className="font-label text-label-sm text-on-practice-container">Ativo</span>
                  ) : null}
                </button>
              ))}
            </m.div>
          ) : null}
          </AnimatePresence>
        </div>

        {onOpenSearch ? (
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label={`Buscar no MedFlow (${searchShortcutLabel})`}
            className="w-full flex items-center justify-between gap-sm px-md py-xs bg-surface border border-outline rounded-md text-on-surface-secondary font-body text-body-md transition-colors duration-120 ease-out hover:bg-surface-subtle hover:text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span className="inline-flex items-center gap-sm">
              <Search className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Buscar...</span>
            </span>
            <kbd className="px-xs py-xxs rounded-sm bg-surface-card border border-outline font-label text-[11px] text-on-surface-muted">
              {searchShortcutLabel}
            </kbd>
          </button>
        ) : null}

        {/* Menu Principal */}
        <nav aria-label="Navegação principal" className="flex flex-col gap-xs">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const isActive = !isSettingsActive && activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                aria-current={isActive ? "page" : undefined}
                className={`relative w-full flex items-center justify-between gap-md px-md py-sm rounded-md font-label text-body-medium transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  isActive
                    ? "text-on-primary-container"
                    : "text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface"
                }`}
              >
                {isActive ? (
                  <SlidingPill
                    layoutId="sidebar-nav-indicator"
                    className="inset-0 rounded-md bg-primary-container"
                  />
                ) : null}
                <span className="relative flex items-center gap-md">
                  <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>{label}</span>
                </span>
                {id === "pratica" && practiceAttention ? (
                  <span
                    aria-label="Prática de hoje para registrar"
                    className="relative w-2 h-2 rounded-full bg-practice"
                  />
                ) : null}
                {id === "estudos" && pendingReviewsCount > 0 ? (
                  <span className="relative inline-flex items-center justify-center min-w-[20px] h-5 px-xs rounded-full bg-warning-container text-warning font-label text-label-sm tabular-nums">
                    {pendingReviewsCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Rodapé da Sidebar */}
      <div className="pt-page-margin border-t border-outline flex flex-col gap-sm">
        <button
          type="button"
          onClick={onToggleWeekParity}
          aria-label="Alternar ciclo Semana A ou Semana B"
          className="w-full flex items-center justify-between px-sm py-xs rounded-md transition-colors duration-120 ease-out hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <span className="font-label text-label-sm text-on-surface-secondary">Ciclo ativo</span>
          <span className="inline-flex items-center px-sm py-xs rounded-full bg-practice-container text-on-practice-container font-label text-label-sm overflow-hidden">
            <AnimatePresence mode="popLayout" initial={false}>
              <m.span
                key={weekParity}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0, transition: FADE }}
                exit={{ opacity: 0, y: -6, transition: FADE_EXIT }}
              >
                {weekParity === "week_a" ? "Semana A" : "Semana B"}
              </m.span>
            </AnimatePresence>
          </span>
        </button>

        {user ? (
          <button
            type="button"
            onClick={onOpenAuth}
            className="w-full flex items-center gap-sm px-sm py-sm rounded-md bg-primary-container border border-primary/20 text-on-surface text-left transition-opacity duration-120 ease-out hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Cloud
              className={`w-4 h-4 shrink-0 ${
                syncState.status === "error" ? "text-error" : "text-primary"
              }`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span className="flex flex-col min-w-0">
              <span className="font-label text-body-medium leading-tight truncate">
                {user.email?.split("@")[0] || "Conectado"}
              </span>
              <span className="font-label text-label-sm text-on-surface-secondary leading-tight">
                {syncState.status === "syncing"
                  ? "Sincronizando..."
                  : syncState.status === "error"
                    ? "Erro na nuvem"
                    : "Nuvem ativa"}
              </span>
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="w-full flex items-center gap-sm px-sm py-sm rounded-md bg-primary text-on-primary text-left transition-opacity duration-120 ease-out hover:opacity-90 active:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <LogIn className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="flex flex-col min-w-0">
              <span className="font-label text-body-medium leading-tight">
                Entrar / Criar conta
              </span>
              <span className="font-label text-label-sm text-primary-container leading-tight">
                Salvar na nuvem
              </span>
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenSettings}
          aria-current={isSettingsActive ? "page" : undefined}
          className={`relative w-full flex items-center gap-md px-md py-sm rounded-md font-label text-body-medium transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
            isSettingsActive
              ? "text-on-primary-container"
              : "text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface"
          }`}
        >
          {isSettingsActive ? (
            <SlidingPill
              layoutId="sidebar-nav-indicator"
              className="inset-0 rounded-md bg-primary-container"
            />
          ) : null}
          <Settings className="relative w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="relative">Ajustes e Gestão</span>
        </button>
      </div>
    </aside>
  );
}
