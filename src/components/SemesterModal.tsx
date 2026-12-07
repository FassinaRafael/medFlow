import { useEffect, useState, type FormEvent } from "react";
import { toDateKey } from "../lib/dateUtils";
import { formatErrorMessage } from "../lib/errorUtils";
import type { Semester } from "../types/domain";
import { ModalSheet } from "./ModalSheet";

interface SemesterModalProps {
  open: boolean;
  initialSemester: Semester | null;
  canArchive?: boolean;
  onClose: () => void;
  onCreate: (payload: {
    name: string;
    shortName: string;
    code: string;
    subgroup: string;
    weekAStartDate: string;
    activate: boolean;
    archivePrevious: boolean;
  }) => Promise<void>;
  onUpdate: (
    semesterId: string,
    updates: Partial<
      Pick<Semester, "name" | "shortName" | "code" | "subgroup" | "weekAStartDate" | "isArchived">
    >,
  ) => Promise<void>;
  onActivate: (semesterId: string) => Promise<void>;
  onArchive: (semesterId: string) => Promise<void>;
}

export function SemesterModal({
  open,
  initialSemester,
  canArchive = true,
  onClose,
  onCreate,
  onUpdate,
  onActivate,
  onArchive,
}: SemesterModalProps) {
  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [code, setCode] = useState("");
  const [subgroup, setSubgroup] = useState("Subgrupo 3");
  const [weekAStartDate, setWeekAStartDate] = useState(toDateKey(new Date()));
  const [archivePrevious, setArchivePrevious] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialSemester) {
      setName(initialSemester.name);
      setShortName(initialSemester.shortName);
      setCode(initialSemester.code);
      setSubgroup(initialSemester.subgroup);
      setWeekAStartDate(initialSemester.weekAStartDate);
    } else {
      setName("7º Período (2027/1)");
      setShortName("7º Período");
      setCode("P7");
      setSubgroup("Subgrupo 3");
      setWeekAStartDate(toDateKey(new Date()));
      setArchivePrevious(true);
    }
    setError(null);
  }, [open, initialSemester]);

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError("Informe o nome do período.");
      return;
    }

    setSubmitting(true);
    try {
      if (initialSemester) {
        await onUpdate(initialSemester.id, {
          name: name.trim(),
          shortName: shortName.trim() || name.trim(),
          code: code.trim().toUpperCase() || "P",
          subgroup: subgroup.trim() || "Subgrupo 3",
          weekAStartDate,
        });
      } else {
        await onCreate({
          name: name.trim(),
          shortName: shortName.trim() || name.trim(),
          code: code.trim().toUpperCase() || "P7",
          subgroup: subgroup.trim() || "Subgrupo 3",
          weekAStartDate,
          activate: true,
          archivePrevious,
        });
      }
      onClose();
    } catch (err) {
      setError(formatErrorMessage(err, "Erro ao salvar período."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleActivate = async (): Promise<void> => {
    if (!initialSemester) return;
    setError(null);
    setSubmitting(true);
    try {
      await onActivate(initialSemester.id);
      onClose();
    } catch (err) {
      setError(formatErrorMessage(err, "Erro ao ativar período."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchive = async (): Promise<void> => {
    if (!initialSemester) return;
    setError(null);
    setSubmitting(true);
    try {
      await onArchive(initialSemester.id);
      onClose();
    } catch (err) {
      setError(formatErrorMessage(err, "Erro ao arquivar período."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={initialSemester ? "Gerenciar período" : "Novo período acadêmico"}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-md">
        {error ? (
          <p role="alert" className="px-md py-sm rounded-md bg-error-container text-error font-body text-body-md">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col gap-xs">
          <label htmlFor="sem-name" className="font-label text-label-md text-on-surface">
            Nome completo
          </label>
          <input
            id="sem-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: 7º Período (2027/1)"
            required
            className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-sm">
          <div className="flex flex-col gap-xs">
            <label htmlFor="sem-short" className="font-label text-label-md text-on-surface">
              Nome no topo
            </label>
            <input
              id="sem-short"
              type="text"
              value={shortName}
              onChange={(e) => setShortName(e.target.value)}
              placeholder="Ex.: 7º Período"
              required
              className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-xs">
            <label htmlFor="sem-code" className="font-label text-label-md text-on-surface">
              Sigla
            </label>
            <input
              id="sem-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="P7"
              maxLength={8}
              required
              className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-sm">
          <div className="flex flex-col gap-xs">
            <label htmlFor="sem-subgroup" className="font-label text-label-md text-on-surface">
              Subgrupo
            </label>
            <input
              id="sem-subgroup"
              type="text"
              value={subgroup}
              onChange={(e) => setSubgroup(e.target.value)}
              placeholder="Subgrupo 3"
              className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-xs">
            <label htmlFor="sem-weeka" className="font-label text-label-md text-on-surface">
              Início da Semana A
            </label>
            <input
              id="sem-weeka"
              type="date"
              value={weekAStartDate}
              onChange={(e) => setWeekAStartDate(e.target.value)}
              required
              className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {!initialSemester ? (
          <label className="inline-flex items-center gap-sm cursor-pointer">
            <input
              type="checkbox"
              checked={archivePrevious}
              onChange={(e) => setArchivePrevious(e.target.checked)}
              className="w-4 h-4 rounded-sm border-outline-dashed text-primary focus:ring-primary"
            />
            <span className="font-body text-body-md text-on-surface">
              Arquivar período atual como somente leitura
            </span>
          </label>
        ) : null}

        <div className="flex flex-col gap-sm pt-xs">
          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center px-page-margin py-sm bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
          >
            {submitting
              ? "Salvando..."
              : initialSemester
                ? "Salvar alterações"
                : "Criar e ativar período"}
          </button>

          {initialSemester ? (
            <div className="grid grid-cols-2 gap-sm">
              {!initialSemester.isActive ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleActivate()}
                  className="px-md py-sm min-h-[40px] bg-primary-container text-primary rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
                >
                  Tornar ativo
                </button>
              ) : null}
              {!initialSemester.isArchived ? (
                <button
                  type="button"
                  disabled={submitting || !canArchive}
                  title={
                    !canArchive
                      ? "Crie ou ative outro período antes de arquivar este."
                      : undefined
                  }
                  onClick={() => void handleArchive()}
                  className="px-md py-sm min-h-[40px] bg-surface-subtle text-on-surface-secondary border border-outline rounded-md font-label text-body-medium hover:bg-outline/30 disabled:opacity-45"
                >
                  Arquivar período
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </form>
    </ModalSheet>
  );
}
