import { useState } from "react";
import { Compass, FileText, Lightbulb, ListChecks, ShieldCheck } from "lucide-react";
import type { LegalDocumentId } from "../../lib/legalDocuments";
import { LegalDocumentModal } from "../LegalDocumentModal";
import { SETTINGS_CARD, SettingsGroup, SettingsLinkRow } from "./SettingsPrimitives";

interface HelpSettingsProps {
  onOpenOnboarding: () => void;
  /** Present only when the "Primeiros passos" card was dismissed and can return. */
  onShowGettingStarted?: () => void;
  onResetHints?: () => void;
}

export function HelpSettings({ onOpenOnboarding, onShowGettingStarted, onResetHints }: HelpSettingsProps) {
  const [legalDoc, setLegalDoc] = useState<LegalDocumentId | null>(null);

  return (
    <div className="flex flex-col gap-lg">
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
        {onResetHints ? (
          <SettingsLinkRow
            icon={Lightbulb}
            title="Rever dicas"
            subtitle="As dicas de primeiro uso voltam a aparecer em cada tela"
            onClick={onResetHints}
          />
        ) : null}
      </div>
    </SettingsGroup>

    <SettingsGroup title="Termos e privacidade">
      <div className={`${SETTINGS_CARD} divide-y divide-outline overflow-hidden`}>
        <SettingsLinkRow
          icon={FileText}
          title="Termos de uso"
          subtitle="Regras de uso do MedFlow"
          onClick={() => setLegalDoc("terms")}
        />
        <SettingsLinkRow
          icon={ShieldCheck}
          title="Política de privacidade"
          subtitle="Que dados guardamos, onde e como pedir exclusão"
          onClick={() => setLegalDoc("privacy")}
        />
      </div>
    </SettingsGroup>

    <LegalDocumentModal documentId={legalDoc} onClose={() => setLegalDoc(null)} />
    </div>
  );
}
