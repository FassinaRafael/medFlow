import { Monitor, Moon, Sun } from "lucide-react";
import type { ThemePreference } from "../../lib/theme";
import { SlidingPill } from "../MotionPrimitives";
import { FOCUS_RING, SETTINGS_CARD, SettingsGroup } from "./SettingsPrimitives";

interface AppearanceSettingsProps {
  themePreference: ThemePreference;
  onChangeThemePreference: (pref: ThemePreference) => void;
}

const THEME_OPTIONS = [
  { id: "light", label: "Claro", Icon: Sun },
  { id: "dark", label: "Escuro", Icon: Moon },
  { id: "system", label: "Sistema", Icon: Monitor },
] as const;

export function AppearanceSettings({
  themePreference,
  onChangeThemePreference,
}: AppearanceSettingsProps) {
  return (
    <SettingsGroup title="Tema" description="Sistema acompanha o modo claro ou escuro do aparelho.">
      <div className={`${SETTINGS_CARD} p-md`}>
        <div
          role="radiogroup"
          aria-label="Selecionar tema de exibição"
          className="grid grid-cols-3 p-xs bg-surface-subtle border border-outline rounded-md gap-xs"
        >
          {THEME_OPTIONS.map(({ id, label, Icon }) => {
            const selected = themePreference === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onChangeThemePreference(id)}
                className={`relative isolate py-2 px-sm min-h-[40px] rounded-sm font-label text-body-medium inline-flex items-center justify-center gap-xs transition-colors duration-120 ease-out ${FOCUS_RING} ${
                  selected ? "text-on-surface" : "text-on-surface-secondary hover:text-on-surface"
                }`}
              >
                {selected ? (
                  <SlidingPill
                    layoutId="settings-theme-pill"
                    className="inset-0 -z-10 rounded-sm bg-surface-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                  />
                ) : null}
                <Icon
                  className="w-4 h-4 shrink-0 text-primary"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </SettingsGroup>
  );
}
