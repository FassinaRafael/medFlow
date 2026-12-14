import { BookOpen, CalendarCheck, CalendarDays, Settings, Stethoscope } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { SPRING_SNAPPY, TAP_SCALE } from "../lib/motion";
import type { AppTab } from "../types/domain";
import { SlidingPill } from "./MotionPrimitives";

const TAB_INDICATOR_CLASS = "top-0 left-[calc(50%-12px)] w-6 h-0.5 rounded-full bg-primary";

interface BottomTabBarProps {
  activeTab: AppTab;
  isSettingsActive?: boolean;
  onSelectTab: (tab: AppTab) => void;
  onOpenSettings: () => void;
  pendingReviewsCount?: number;
  /** Today's practice ended and wasn't registered yet. */
  practiceAttention?: boolean;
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
  practiceAttention = false,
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
            <m.button
              key={id}
              type="button"
              whileTap={TAP_SCALE}
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? "page" : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 py-xs rounded-md transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                isActive
                  ? "text-primary"
                  : "text-on-surface-secondary hover:text-on-surface"
              }`}
            >
              {isActive ? <SlidingPill layoutId="bottom-tab-indicator" className={TAB_INDICATOR_CLASS} /> : null}
              <span className="relative">
                <Icon className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                <AnimatePresence initial={false}>
                  {id === "estudos" && pendingReviewsCount > 0 ? (
                    <m.span
                      key="pending-dot"
                      aria-label={`${pendingReviewsCount} revisões pendentes`}
                      initial={{ scale: 0, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1, transition: SPRING_SNAPPY }}
                      exit={{ scale: 0, opacity: 0, transition: { duration: 0.12 } }}
                      className="absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full bg-warning"
                    />
                  ) : null}
                  {id === "pratica" && practiceAttention ? (
                    <m.span
                      key="practice-dot"
                      aria-label="Prática de hoje para registrar"
                      initial={{ scale: 0, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1, transition: SPRING_SNAPPY }}
                      exit={{ scale: 0, opacity: 0, transition: { duration: 0.12 } }}
                      className="absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full bg-practice"
                    />
                  ) : null}
                </AnimatePresence>
              </span>
              <span className="font-label text-label-sm">{label}</span>
            </m.button>
          );
        })}

        <m.button
          type="button"
          whileTap={TAP_SCALE}
          onClick={onOpenSettings}
          aria-current={isSettingsActive ? "page" : undefined}
          aria-label="Ajustes e Gestão"
          className={`relative flex flex-col items-center justify-center gap-1 py-xs rounded-md transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
            isSettingsActive
              ? "text-primary"
              : "text-on-surface-secondary hover:text-on-surface"
          }`}
        >
          {isSettingsActive ? (
            <SlidingPill layoutId="bottom-tab-indicator" className={TAB_INDICATOR_CLASS} />
          ) : null}
          <Settings className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          <span className="font-label text-label-sm">Ajustes</span>
        </m.button>
      </div>
    </nav>
  );
}
