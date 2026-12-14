import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { User } from "@supabase/supabase-js";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { ArrowLeft } from "lucide-react";
import type { CloudSyncState, LocalSnapshot } from "../lib/cloudSync";
import type { ThemePreference } from "../lib/theme";
import type { PracticeLocation, Semester } from "../types/domain";
import type { ReminderPrefs } from "../lib/notificationSupport";
import {
  DEFAULT_DESKTOP_SECTION,
  getSettingsSectionLabel,
  SETTINGS_SECTIONS,
  summarizeSettingsSection,
  type SettingsSectionId,
} from "../lib/settingsSections";
import { FADE, FADE_EXIT } from "../lib/motion";
import { useIsDesktop } from "../hooks/useMediaQuery";
import { RemindersSettingsSection } from "../components/RemindersSettingsSection";
import { SettingsCategoryList } from "../components/settings/SettingsCategoryList";
import { AccountSettings } from "../components/settings/AccountSettings";
import { ScheduleSettings } from "../components/settings/ScheduleSettings";
import { AppearanceSettings } from "../components/settings/AppearanceSettings";
import { HelpSettings } from "../components/settings/HelpSettings";
import { DataSettings } from "../components/settings/DataSettings";
import { FOCUS_RING } from "../components/settings/SettingsPrimitives";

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
  onNotify: (message: string, kind?: "success" | "error") => void;
  reminderPrefs?: ReminderPrefs;
  onChangeReminderPrefs?: (next: ReminderPrefs) => void;
  pendingReviewsCount?: number;
  /** Downloads a JSON backup of every local table. */
  onExportBackup?: () => Promise<void>;
  /** Replaces every local table (and the cloud copy, when signed in) with a backup. */
  onRestoreBackup?: (snapshot: LocalSnapshot) => Promise<void>;
  /** Shown only when the "Primeiros passos" card was dismissed and can return. */
  onShowGettingStarted?: () => void;
  /** "Rever dicas": first-use hints show again. */
  onResetHints?: () => void;
  /** Category to open directly (mobile: its page; `lg`: selected in the list). */
  initialSection?: SettingsSectionId;
}

const BACK_BUTTON = `inline-flex items-center justify-center w-10 h-10 shrink-0 bg-surface-card text-on-surface-secondary border border-outline rounded-md shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors duration-120 ease-out hover:bg-surface-subtle hover:text-on-surface ${FOCUS_RING}`;

export function SettingsScreen(props: SettingsScreenProps) {
  const {
    semesters,
    locations,
    user,
    syncState,
    onBack,
    themePreference = "system",
    reminderPrefs,
    initialSection,
  } = props;

  const isDesktop = useIsDesktop();
  const reduceMotion = useReducedMotion();
  const [selected, setSelected] = useState<SettingsSectionId | null>(initialSection ?? null);
  const [direction, setDirection] = useState<1 | -1>(1);
  const detailHeadingRef = useRef<HTMLHeadingElement>(null);
  const listHeadingRef = useRef<HTMLHeadingElement>(null);
  const isFirstRender = useRef(true);

  const effectiveSection: SettingsSectionId | null = isDesktop
    ? (selected ?? DEFAULT_DESKTOP_SECTION)
    : selected;

  const summaryInput = {
    email: user?.email ?? null,
    syncStatus: syncState.status,
    semesterCount: semesters.length,
    locationCount: locations.length,
    pushEnabled: reminderPrefs?.pushEnabled ?? false,
    themePreference,
  };
  const summaries = Object.fromEntries(
    SETTINGS_SECTIONS.map((s) => [s.id, summarizeSettingsSection(s.id, summaryInput)]),
  ) as Record<SettingsSectionId, string>;

  // Move focus to the new page title so keyboard and screen reader users follow the change.
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (!isDesktop) window.scrollTo({ top: 0 });
    (effectiveSection ? detailHeadingRef : listHeadingRef).current?.focus({ preventScroll: true });
  }, [effectiveSection, isDesktop]);

  const openSection = (id: SettingsSectionId): void => {
    setDirection(1);
    setSelected(id);
  };

  const backToList = (): void => {
    setDirection(-1);
    setSelected(null);
  };

  const list = (
    <SettingsCategoryList
      selected={isDesktop ? effectiveSection : null}
      summaries={summaries}
      email={user?.email ?? null}
      syncError={syncState.status === "error"}
      themePreference={themePreference}
      onSelect={openSection}
    />
  );

  const detail = effectiveSection ? (
    <SectionContent section={effectiveSection} {...props} themePreference={themePreference} />
  ) : null;

  if (isDesktop) {
    return (
      <div className="grid grid-cols-[280px_minmax(0,1fr)] h-screen overflow-hidden bg-surface">
        <div className="h-full overflow-y-auto border-r border-outline px-md pt-lg pb-xl flex flex-col gap-lg">
          <h1
            ref={listHeadingRef}
            tabIndex={-1}
            className="font-headline text-headline-lg text-on-surface px-xs outline-none"
          >
            Ajustes e Gestão
          </h1>
          {list}
        </div>

        <div className="h-full overflow-y-auto">
          <div className="max-w-[720px] px-xl pt-lg pb-xl flex flex-col gap-lg">
            <header className="flex flex-col gap-xxs">
              <span className="font-label text-label-md text-on-surface-secondary">Ajustes</span>
              <h2
                ref={detailHeadingRef}
                tabIndex={-1}
                className="font-headline text-headline-lg text-on-surface outline-none"
              >
                {effectiveSection ? getSettingsSectionLabel(effectiveSection) : ""}
              </h2>
            </header>
            <AnimatePresence mode="wait" initial={false}>
              <m.div
                key={effectiveSection}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: FADE }}
                exit={{ opacity: 0, transition: FADE_EXIT }}
              >
                {detail}
              </m.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    );
  }

  const offset = reduceMotion ? 0 : 16 * direction;

  return (
    <div className="flex flex-col min-h-screen bg-surface overflow-x-hidden">
      <AnimatePresence mode="wait" initial={false}>
        <m.div
          key={effectiveSection ?? "list"}
          initial={{ opacity: 0, x: offset }}
          animate={{ opacity: 1, x: 0, transition: FADE }}
          exit={{ opacity: 0, x: -offset, transition: FADE_EXIT }}
          className="flex flex-col flex-1"
        >
          {effectiveSection ? (
            <>
              <MobileHeader
                onBack={backToList}
                backLabel="Voltar para Ajustes"
                eyebrow="Ajustes"
                title={getSettingsSectionLabel(effectiveSection)}
                headingRef={detailHeadingRef}
                headingLevel="h2"
              />
              <main className="flex-1 px-page-margin pb-[calc(6rem+env(safe-area-inset-bottom,0px))]">
                {detail}
              </main>
            </>
          ) : (
            <>
              <MobileHeader
                onBack={onBack}
                backLabel="Fechar Ajustes"
                title="Ajustes e Gestão"
                headingRef={listHeadingRef}
                headingLevel="h1"
              />
              <main className="flex-1 px-page-margin pb-[calc(6rem+env(safe-area-inset-bottom,0px))]">
                {list}
              </main>
            </>
          )}
        </m.div>
      </AnimatePresence>
    </div>
  );
}

interface MobileHeaderProps {
  onBack: () => void;
  backLabel: string;
  eyebrow?: string;
  title: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  headingLevel: "h1" | "h2";
}

function MobileHeader({
  onBack,
  backLabel,
  eyebrow,
  title,
  headingRef,
  headingLevel: Heading,
}: MobileHeaderProps) {
  return (
    <header className="px-page-margin pt-xl pb-md flex items-center gap-md">
      <button type="button" onClick={onBack} aria-label={backLabel} className={BACK_BUTTON}>
        <ArrowLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
      </button>
      <div className="flex flex-col min-w-0">
        {eyebrow ? (
          <span className="font-label text-label-md text-on-surface-secondary">{eyebrow}</span>
        ) : null}
        <Heading
          ref={headingRef}
          tabIndex={-1}
          className="font-headline text-headline-lg text-on-surface truncate outline-none"
        >
          {title}
        </Heading>
      </div>
    </header>
  );
}

type SectionContentProps = SettingsScreenProps & {
  section: SettingsSectionId;
  themePreference: ThemePreference;
};

function SectionContent({ section, ...p }: SectionContentProps): ReactNode {
  switch (section) {
    case "account":
      return (
        <AccountSettings
          user={p.user}
          syncState={p.syncState}
          onOpenAuth={p.onOpenAuth}
          onSyncNow={p.onSyncNow}
          onNotify={p.onNotify}
        />
      );
    case "schedule":
      return (
        <ScheduleSettings
          user={p.user}
          semesters={p.semesters}
          locations={p.locations}
          onStartImport={p.onStartImport}
          onShareSchedule={p.onShareSchedule}
          canShareSchedule={p.canShareSchedule ?? false}
          onOpenSemesterModal={p.onOpenSemesterModal}
          onOpenLocationModal={p.onOpenLocationModal}
        />
      );
    case "reminders":
      return p.reminderPrefs && p.onChangeReminderPrefs ? (
        <RemindersSettingsSection
          prefs={p.reminderPrefs}
          onChangePrefs={p.onChangeReminderPrefs}
          pendingReviewsCount={p.pendingReviewsCount ?? 0}
          userId={p.user?.id ?? null}
          onOpenAuth={p.onOpenAuth}
          onNotify={p.onNotify}
        />
      ) : null;
    case "appearance":
      return p.onChangeThemePreference ? (
        <AppearanceSettings
          themePreference={p.themePreference}
          onChangeThemePreference={p.onChangeThemePreference}
        />
      ) : null;
    case "help":
      return (
        <HelpSettings
          onOpenOnboarding={p.onOpenOnboarding}
          onShowGettingStarted={p.onShowGettingStarted}
          onResetHints={p.onResetHints}
        />
      );
    case "data":
      return (
        <DataSettings
          isSignedIn={Boolean(p.user)}
          onExportBackup={p.onExportBackup}
          onRestoreBackup={p.onRestoreBackup}
          onClearAllData={p.onClearAllData}
          onNotify={p.onNotify}
        />
      );
  }
}
