import { useEffect, useState, type FormEvent } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { formatErrorMessage } from "../lib/errorUtils";
import type { PracticeLocation } from "../types/domain";
import { ModalSheet } from "./ModalSheet";

interface LocationModalProps {
  open: boolean;
  initialLocation: PracticeLocation | null;
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    name: string;
    address: string;
    mapsUrl: string;
    defaultChecklist: string[];
  }) => Promise<void>;
  onDelete?: (locationId: string) => Promise<void>;
}

export function LocationModal({
  open,
  initialLocation,
  onClose,
  onSave,
  onDelete,
}: LocationModalProps) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [mapsUrl, setMapsUrl] = useState("");
  const [checklist, setChecklist] = useState<string[]>([]);
  const [newItem, setNewItem] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialLocation) {
      setName(initialLocation.name);
      setAddress(initialLocation.address);
      setMapsUrl(initialLocation.mapsUrl);
      setChecklist(initialLocation.defaultChecklist);
    } else {
      setName("");
      setAddress("");
      setMapsUrl("");
      setChecklist(["Jaleco branco", "Estetoscópio", "Crachá da faculdade"]);
    }
    setNewItem("");
    setError(null);
    setConfirmDelete(false);
  }, [open, initialLocation]);

  const handleAddChecklistItem = (): void => {
    const clean = newItem.trim();
    if (!clean) return;
    if (!checklist.includes(clean)) {
      setChecklist((prev) => [...prev, clean]);
    }
    setNewItem("");
  };

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError("Informe o nome do local de prática.");
      return;
    }

    setSubmitting(true);
    try {
      await onSave({
        id: initialLocation?.id,
        name: name.trim(),
        address: address.trim(),
        mapsUrl: mapsUrl.trim(),
        defaultChecklist: checklist,
      });
      onClose();
    } catch (err) {
      setError(formatErrorMessage(err, "Erro ao salvar local."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (): Promise<void> => {
    if (!initialLocation || !onDelete) return;
    setError(null);
    setSubmitting(true);
    try {
      await onDelete(initialLocation.id);
      onClose();
    } catch (err) {
      setError(formatErrorMessage(err, "Erro ao excluir local."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={initialLocation ? initialLocation.name : "Novo local de prática"}
      subtitle="Reutilizável entre todos os períodos acadêmicos"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-md">
        {error ? (
          <p role="alert" className="px-md py-sm rounded-md bg-error-container text-error font-body text-body-md">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col gap-xs">
          <label htmlFor="loc-name" className="font-label text-label-md text-on-surface">
            Nome do local
          </label>
          <input
            id="loc-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: UPA Castelândia"
            required
            className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-xs">
          <label htmlFor="loc-address" className="font-label text-label-md text-on-surface">
            Endereço completo
          </label>
          <input
            id="loc-address"
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Rua, bairro, cidade"
            className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-xs">
          <label htmlFor="loc-maps" className="font-label text-label-md text-on-surface">
            Link Google Maps (opcional)
          </label>
          <input
            id="loc-maps"
            type="url"
            value={mapsUrl}
            onChange={(e) => setMapsUrl(e.target.value)}
            placeholder="Gerado automaticamente se vazio"
            className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-sm">
          <span className="font-label text-label-md text-on-surface">
            Checklist padrão antes de sair
          </span>

          <div className="flex gap-xs">
            <input
              type="text"
              aria-label="Novo item do checklist"
              value={newItem}
              onChange={(e) => setNewItem(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddChecklistItem();
                }
              }}
              placeholder="Adicionar item (ex.: Carimbo)"
              className="flex-1 px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddChecklistItem}
              aria-label="Incluir item"
              className="inline-flex items-center justify-center w-10 h-10 bg-primary-container text-primary border border-primary/20 rounded-md"
            >
              <Plus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <ul className="flex flex-col gap-xs">
            {checklist.map((item) => (
              <li
                key={item}
                className="bg-surface border border-outline rounded-md px-md py-xs flex items-center justify-between gap-sm"
              >
                <span className="font-body text-body-md text-on-surface">{item}</span>
                <button
                  type="button"
                  onClick={() => setChecklist((prev) => prev.filter((x) => x !== item))}
                  aria-label={`Remover ${item}`}
                  className="w-10 h-10 -mr-xs inline-flex items-center justify-center rounded-md text-on-surface-secondary hover:bg-error-container hover:text-error shrink-0"
                >
                  <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center gap-sm pt-xs">
          {initialLocation && onDelete ? (
            confirmDelete ? (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDelete()}
                className="inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-error text-on-error rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
              >
                <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Confirmar exclusão</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-error-container text-error rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
              >
                <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Excluir</span>
              </button>
            )
          ) : null}
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 inline-flex items-center justify-center px-page-margin py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium hover:opacity-90 disabled:opacity-45"
          >
            {submitting ? "Salvando..." : "Salvar local"}
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}
