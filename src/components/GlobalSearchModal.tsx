import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  CalendarClock,
  Clock,
  FileText,
  Folder,
  MapPin,
  Search,
  X,
} from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { FADE, FADE_EXIT } from "../lib/motion";
import { registerOpenPanel } from "../lib/openPanels";
import {
  searchWorkspace,
  type GlobalSearchInput,
  type SearchResultItem,
  type SearchResultKind,
} from "../lib/globalSearchEngine";

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  input: GlobalSearchInput;
  onSelect: (item: SearchResultItem) => void;
}

const FILTER_OPTIONS: Array<{ id: SearchResultKind | "all"; label: string }> = [
  { id: "all", label: "Tudo" },
  { id: "note", label: "Anotações" },
  { id: "topic", label: "Temas" },
  { id: "exam", label: "Provas" },
  { id: "class", label: "Aulas" },
  { id: "subject", label: "Disciplinas" },
  { id: "location", label: "Locais" },
];

function ResultIcon({ kind }: { kind: SearchResultKind }) {
  const cls = "w-4 h-4 shrink-0";
  switch (kind) {
    case "note":
      return <FileText className={`${cls} text-practice`} strokeWidth={1.75} aria-hidden="true" />;
    case "topic":
      return <BookOpen className={`${cls} text-primary`} strokeWidth={1.75} aria-hidden="true" />;
    case "exam":
      return <CalendarClock className={`${cls} text-warning`} strokeWidth={1.75} aria-hidden="true" />;
    case "subject":
      return <Folder className={`${cls} text-theory`} strokeWidth={1.75} aria-hidden="true" />;
    case "class":
      return <Clock className={`${cls} text-theory`} strokeWidth={1.75} aria-hidden="true" />;
    case "location":
      return <MapPin className={`${cls} text-practice`} strokeWidth={1.75} aria-hidden="true" />;
  }
}

export function GlobalSearchModal({
  open,
  onClose,
  input,
  onSelect,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SearchResultKind | "all">("all");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    return registerOpenPanel();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setFilter("all");
    setActiveIndex(0);
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(id);
  }, [open]);

  const results = useMemo(
    () => searchWorkspace(input, query, { filter, limit: 24 }),
    [input, query, filter],
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query, filter]);

  const handleSelectItem = (item: SearchResultItem): void => {
    onClose();
    onSelect(item);
  };

  return (
    <AnimatePresence>
      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Busca rápida no MedFlow"
          className="fixed inset-0 z-50 flex items-start justify-center pt-[6vh] lg:pt-[12vh] px-3"
        >
          <m.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: FADE }}
            exit={{ opacity: 0, transition: FADE_EXIT }}
            onClick={onClose}
            className="fixed inset-0 bg-on-surface/35 backdrop-blur-[2px]"
          />

          <m.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: FADE }}
            exit={{ opacity: 0, y: -6, scale: 0.98, transition: FADE_EXIT }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                if (results.length > 0) {
                  setActiveIndex((i) => (i + 1) % results.length);
                }
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                if (results.length > 0) {
                  setActiveIndex((i) => (i - 1 + results.length) % results.length);
                }
              } else if (e.key === "Enter" && results[activeIndex]) {
                e.preventDefault();
                handleSelectItem(results[activeIndex]!);
              }
            }}
            className="relative z-10 w-full max-w-[580px] max-h-[80vh] bg-surface-card border border-outline rounded-lg shadow-[0_18px_48px_rgba(15,23,42,0.2)] flex flex-col overflow-hidden"
          >
            <div className="flex items-center gap-sm px-md py-sm border-b border-outline">
              <Search className="w-4 h-4 text-on-surface-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar anotações, temas, provas, aulas, locais..."
                aria-label="Buscar no MedFlow"
                className="flex-1 min-w-0 bg-transparent border-0 py-xs font-body text-body-md text-on-surface placeholder:text-on-surface-muted focus:ring-0 focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar busca"
                className="inline-flex items-center justify-center w-8 h-8 rounded-md text-on-surface-secondary hover:bg-surface-subtle hover:text-on-surface shrink-0"
              >
                <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-xs px-md py-xs border-b border-outline overflow-x-auto no-scrollbar">
              {FILTER_OPTIONS.map((opt) => {
                const selected = filter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilter(opt.id)}
                    aria-pressed={selected}
                    className={`shrink-0 px-sm py-1 rounded-full font-label text-label-sm transition-colors duration-120 ease-out ${
                      selected
                        ? "bg-primary text-on-primary"
                        : "bg-surface-subtle text-on-surface-secondary hover:text-on-surface"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-xs">
              {results.length === 0 ? (
                <p className="px-md py-xl text-center font-body text-body-md text-on-surface-secondary">
                  {query.trim()
                    ? `Nenhum resultado para "${query.trim()}".`
                    : "Nenhum item encontrado nesta categoria."}
                </p>
              ) : (
                <div className="flex flex-col gap-0.5">
                  {!query.trim() ? (
                    <p className="px-sm py-xs font-label text-label-sm uppercase tracking-[0.04em] text-on-surface-muted">
                      Sugestões rápidas
                    </p>
                  ) : null}
                  {results.map((item, idx) => {
                    const isActive = idx === activeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => handleSelectItem(item)}
                        className={`w-full text-left px-sm py-sm rounded-md flex items-center gap-sm transition-colors duration-100 ease-out ${
                          isActive
                            ? "bg-primary-container"
                            : "hover:bg-surface-subtle"
                        }`}
                      >
                        <div className="w-8 h-8 rounded-md bg-surface-subtle border border-outline flex items-center justify-center shrink-0">
                          <ResultIcon kind={item.kind} />
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col">
                          <span className="font-body text-body-medium text-on-surface truncate">
                            {item.title}
                          </span>
                          <span className="font-label text-label-sm text-on-surface-secondary truncate">
                            {item.subtitle}
                          </span>
                        </div>
                        {item.badge ? (
                          <span className="shrink-0 px-xs py-xxs rounded-full bg-warning-container text-warning font-label text-label-sm">
                            {item.badge}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <footer className="hidden lg:flex items-center justify-between px-md py-xs border-t border-outline bg-surface-subtle font-label text-label-sm text-on-surface-muted">
              <span>↑↓ navegar · Enter abrir · Esc fechar</span>
              <span className="tabular-nums">{results.length} resultado{results.length === 1 ? "" : "s"}</span>
            </footer>
          </m.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
