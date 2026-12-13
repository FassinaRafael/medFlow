import { Compass, ListChecks } from "lucide-react";
import { SETTINGS_CARD, SettingsGroup, SettingsLinkRow } from "./SettingsPrimitives";

interface HelpSettingsProps {
  onOpenOnboarding: () => void;
  /** Present only when the "Primeiros passos" card was dismissed and can return. */
  onShowGettingStarted?: () => void;
}

export function HelpSettings({ onOpenOnboarding, onShowGettingStarted }: HelpSettingsProps) {
  return (
    <SettingsGroup title="Aprender a usar">
      <div className={`${SETTINGS_CARD} divide-y divide-outline overflow-hidden`}>
        <SettingsLinkRow
          icon={Compass}
          title="Ver tutorial de boas-vindas"
          subtitle="Tour rápido pelas abas e pela revisão em etapas"
          onClick={onOpenOnboarding}
        />
        {onShowGettingStarted ? (
          <SettingsLinkRow
            icon={ListChecks}
            title="Mostrar primeiros passos"
            subtitle="Volta o checklist de configuração na tela Hoje"
            onClick={onShowGettingStarted}
          />
        ) : null}
      </div>
    </SettingsGroup>
  );
}
