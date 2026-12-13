import { ChevronDown } from "lucide-react";
import { useDismissable } from "../../hooks/useDismissable";
import type { Semester } from "../../types/domain";

interface SemesterSwitcherProps {
  semesters: Semester[];
  selectedSemester: Semester | undefined;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onSelect: (semesterId: string) => void;
}

/** Mobile title button that opens the academic period menu. */
export function SemesterSwitcher({
  semesters,
  selectedSemester,
  open,
  onToggle,
  onClose,
  onSelect,
}: SemesterSwitcherProps) {
  const menuRef = useDismissable<HTMLDivElement>(open, onClose);

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-label="Selecionar período acadêmico"
        aria-expanded={open}
        className="inline-flex items-center gap-xs min-h-[40px] font-headline text-headline-lg text-on-surface rounded-md transition-opacity duration-120 ease-out hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <span>{selectedSemester?.shortName ?? "Selecionar"}</span>
        <ChevronDown className="w-4 h-4 text-on-surface-secondary shrink-0" strokeWidth={1.75} aria-hidden="true" />
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute left-0 top-10 z-30 w-60 bg-surface-card border border-outline rounded-lg shadow-[0_8px_24px_rgba(15,23,42,0.12)] py-xs"
        >
          {semesters.map((sem) => (
            <button
              key={sem.id}
              type="button"
              role="menuitem"
              onClick={() => {
                onSelect(sem.id);
                onClose();
              }}
              className={`w-full text-left px-md py-sm flex items-center justify-between gap-sm font-body text-body-md hover:bg-surface-subtle ${
                sem.id === selectedSemester?.id ? "text-primary font-medium" : "text-on-surface"
              }`}
            >
              <span className="truncate">{sem.name}</span>
              {sem.isArchived ? (
                <span className="font-label text-label-sm text-on-surface-muted">Arquivo</span>
              ) : sem.isActive ? (
                <span className="font-label text-label-sm text-on-practice-container">Ativo</span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
