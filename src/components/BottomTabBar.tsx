import { BookOpen, CalendarCheck, CalendarDays, Settings, Stethoscope } from "lucide-react";
import type { AppTab } from "../types/domain";

interface BottomTabBarProps {
  activeTab: AppTab;
  isSettingsActive?: boolean;
  onSelectTab: (tab: AppTab) => void;
  onOpenSettings: () => void;
  pendingReviewsCount?: number;
}

const TABS: Array<{
  id: AppTab;
  label: string;
  Icon: typeof CalendarCheck;
}> = [
  { id: "hoje", label: "Hoje", Icon: CalendarCheck },
  { id: "grade", label: "Grade", Icon: CalendarDays },
  { id: "estudos", label: "Estudos", Icon: BookOpen },
  { id: "pratica", label: "Prática", Icon: Stethoscope },
];

export function BottomTabBar({
  activeTab,
  isSettingsActive = false,
  onSelectTab,
  onOpenSettings,
  pendingReviewsCount = 0,
}: BottomTabBarProps) {
  return (
    <nav
      aria-label="Navegação principal"
      className="lg:hidden fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[560px] z-40 bg-surface-card/85 backdrop-blur-md border-t border-outline pb-safe"
    >
      <div className="h-tab-bar px-sm grid grid-cols-5 items-center">
        {TABS.map(({ id, label, Icon }) => {
          const isActive = !isSettingsActive && activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? "page" : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 py-xs rounded-md transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                isActive
                  ? "text-primary"
                  : "text-on-surface-secondary hover:text-on-surface"
              }`}
            >
              <span className="relative">
                <Icon className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                {id === "estudos" && pendingReviewsCount > 0 ? (
                  <span
                    aria-label={`${pendingReviewsCount} revisões pendentes`}
                    className="absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full bg-warning"
                  />
                ) : null}
              </span>
              <span className="font-label text-label-sm">{label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenSettings}
          aria-current={isSettingsActive ? "page" : undefined}
          aria-label="Ajustes e Gestão"
          className={`relative flex flex-col items-center justify-center gap-1 py-xs rounded-md transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
            isSettingsActive
              ? "text-primary"
              : "text-on-surface-secondary hover:text-on-surface"
          }`}
        >
          <Settings className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          <span className="font-label text-label-sm">Ajustes</span>
        </button>
      </div>
    </nav>
  );
}
