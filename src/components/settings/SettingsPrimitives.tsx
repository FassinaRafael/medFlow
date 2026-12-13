import type { ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";

export const SETTINGS_CARD =
  "bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)]";

export const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

interface SettingsGroupProps {
  /** Micro-label above the group (rendered uppercase). Omit for an untitled group. */
  title?: string;
  /** Short helper line under the title. */
  description?: string;
  tone?: "default" | "danger";
  children: ReactNode;
}

/** A titled block inside a settings detail page. */
export function SettingsGroup({
  title,
  description,
  tone = "default",
  children,
}: SettingsGroupProps) {
  return (
    <section className="flex flex-col gap-sm">
      {title ? (
        <div className="flex flex-col gap-xxs px-xs">
          <h3
            className={`font-label text-label-sm uppercase tracking-wider ${
              tone === "danger" ? "text-error" : "text-on-surface-secondary"
            }`}
          >
            {title}
          </h3>
          {description ? (
            <p className="font-body text-body-md text-on-surface-secondary text-pretty">
              {description}
            </p>
          ) : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

interface SettingsLinkRowProps {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  onClick: () => void;
}

/** Tappable row with icon tile, two lines of text and a chevron. */
export function SettingsLinkRow({ icon: Icon, title, subtitle, onClick }: SettingsLinkRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left px-page-margin py-md min-h-[56px] flex items-center justify-between gap-sm transition-colors duration-120 ease-out hover:bg-surface-subtle ${FOCUS_RING}`}
    >
      <div className="flex items-center gap-md min-w-0">
        <div className="w-9 h-9 rounded-md bg-primary-container text-primary flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <div className="flex flex-col min-w-0">
          <span className="font-body text-body-medium text-on-surface">{title}</span>
          {subtitle ? (
            <span className="font-label text-label-sm text-on-surface-secondary">{subtitle}</span>
          ) : null}
        </div>
      </div>
      <ChevronRight
        className="w-4 h-4 text-on-surface-secondary shrink-0"
        strokeWidth={1.75}
        aria-hidden="true"
      />
    </button>
  );
}
