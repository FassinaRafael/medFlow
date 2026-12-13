import {
  Bell,
  CalendarDays,
  ChevronRight,
  Cloud,
  CloudOff,
  Compass,
  HardDrive,
  Monitor,
  Moon,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { SETTINGS_SECTIONS, type SettingsSectionId } from "../../lib/settingsSections";
import type { ThemePreference } from "../../lib/theme";
import { SlidingPill } from "../MotionPrimitives";
import { FOCUS_RING, SETTINGS_CARD } from "./SettingsPrimitives";

interface SettingsCategoryListProps {
  /** Highlighted row on `lg`; `null` on mobile (list page). */
  selected: SettingsSectionId | null;
  summaries: Record<SettingsSectionId, string>;
  email: string | null;
  syncError: boolean;
  themePreference: ThemePreference;
  onSelect: (id: SettingsSectionId) => void;
}

const THEME_ICONS: Record<ThemePreference, LucideIcon> = {
  light: Sun,
  dark: Moon,
  system: Monitor,
};

function iconFor(id: SettingsSectionId, signedIn: boolean, theme: ThemePreference): LucideIcon {
  switch (id) {
    case "account":
      return signedIn ? Cloud : CloudOff;
    case "schedule":
      return CalendarDays;
    case "reminders":
      return Bell;
    case "appearance":
      return THEME_ICONS[theme];
    case "help":
      return Compass;
    case "data":
      return HardDrive;
  }
}

interface RowProps {
  id: SettingsSectionId;
  title: string;
  summary: string;
  icon: LucideIcon;
  selected: boolean;
  large?: boolean;
  summaryTone?: "default" | "error";
  onSelect: (id: SettingsSectionId) => void;
}

function CategoryRow({
  id,
  title,
  summary,
  icon: Icon,
  selected,
  large = false,
  summaryTone = "default",
  onSelect,
}: RowProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(id)}
      aria-current={selected ? "page" : undefined}
      className={`relative isolate w-full text-left px-page-margin lg:px-md flex items-center justify-between gap-sm transition-colors duration-120 ease-out ${FOCUS_RING} ${
        large ? "py-md min-h-[68px]" : "py-sm min-h-[56px]"
      } ${selected ? "" : "hover:bg-surface-subtle"}`}
    >
      {selected ? (
        <SlidingPill
          layoutId="settings-nav-indicator"
          className="inset-0 -z-10 bg-primary-container"
        />
      ) : null}
      <div className="flex items-center gap-md min-w-0">
        <div
          className={`${large ? "w-11 h-11" : "w-9 h-9"} rounded-md flex items-center justify-center shrink-0 ${
            selected ? "bg-surface-card text-primary" : "bg-primary-container text-primary"
          }`}
        >
          <Icon className={large ? "w-5 h-5" : "w-4 h-4"} strokeWidth={1.75} aria-hidden="true" />
        </div>
        <div className="flex flex-col min-w-0">
          <span
            className={`truncate ${
              large ? "font-title text-title-md" : "font-body text-body-medium"
            } ${selected ? "text-on-primary-container" : "text-on-surface"}`}
          >
            {title}
          </span>
          <span
            className={`font-label text-label-sm truncate ${
              summaryTone === "error" ? "text-error" : "text-on-surface-secondary"
            }`}
          >
            {summary}
          </span>
        </div>
      </div>
      <ChevronRight
        className="w-4 h-4 text-on-surface-secondary shrink-0 lg:hidden"
        strokeWidth={1.75}
        aria-hidden="true"
      />
    </button>
  );
}

/** Category index of "Ajustes e Gestão": account card on top, then the grouped list. */
export function SettingsCategoryList({
  selected,
  summaries,
  email,
  syncError,
  themePreference,
  onSelect,
}: SettingsCategoryListProps) {
  const [account, ...rest] = SETTINGS_SECTIONS;
  const signedIn = Boolean(email);

  return (
    <nav aria-label="Categorias de ajustes" className="flex flex-col gap-md">
      <div className={`${SETTINGS_CARD} overflow-hidden`}>
        <CategoryRow
          id={account.id}
          title={email ?? account.label}
          summary={summaries.account}
          summaryTone={signedIn && syncError ? "error" : "default"}
          icon={iconFor(account.id, signedIn, themePreference)}
          selected={selected === account.id}
          large
          onSelect={onSelect}
        />
      </div>

      <div className={`${SETTINGS_CARD} divide-y divide-outline overflow-hidden`}>
        {rest.map((section) => (
          <CategoryRow
            key={section.id}
            id={section.id}
            title={section.label}
            summary={summaries[section.id]}
            icon={iconFor(section.id, signedIn, themePreference)}
            selected={selected === section.id}
            onSelect={onSelect}
          />
        ))}
      </div>
    </nav>
  );
}
