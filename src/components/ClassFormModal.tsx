import { useEffect, useRef, useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { formatErrorMessage } from "../lib/errorUtils";
import type {
  ClassFrequency,
  ClassSession,
  ClassType,
  DayOfWeek,
  PracticeLocation,
  Subject,
} from "../types/domain";
import { ModalSheet } from "./ModalSheet";

interface ClassFormModalProps {
  open: boolean;
  semesterId: string;
  initialClass: ClassSession | null;
  defaultDayOfWeek: DayOfWeek;
  subjects: Subject[];
  locations: PracticeLocation[];
  onClose: () => void;
  onSave: (payload: Omit<ClassSession, "id"> & { id?: string }) => Promise<void>;
  onDelete?: (classId: string) => Promise<void>;
}

export function ClassFormModal({
  open,
  semesterId,
  initialClass,
  defaultDayOfWeek,
  subjects,
  locations,
  onClose,
  onSave,
  onDelete,
}: ClassFormModalProps) {
  const [subjectId, setSubjectId] = useState("");
  const [dayOfWeek, setDayOfWeek] = useState<DayOfWeek>(defaultDayOfWeek);
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("10:00");
  const [classType, setClassType] = useState<ClassType>("theory");
  const [frequency, setFrequency] = useState<ClassFrequency>("weekly");
  const [groupLabel, setGroupLabel] = useState("TODOS");
  const [locationId, setLocationId] = useState<string>("");
  const [roomOrObs, setRoomOrObs] = useState("Sala de aula");
  const [professorOverride, setProfessorOverride] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const prevOpenRef = useRef(false);
  const prevClassIdRef = useRef<string | null>(null);

  useEffect(() => {
    const classId = initialClass?.id ?? null;
    const justOpened = open && !prevOpenRef.current;
    const entityChanged = open && classId !== prevClassIdRef.current;
    prevOpenRef.current = open;
    prevClassIdRef.current = classId;
    if (!justOpened && !entityChanged) return;

    if (initialClass) {
      setSubjectId(initialClass.subjectId);
      setDayOfWeek(initialClass.dayOfWeek);
      setStartTime(initialClass.startTime);
      setEndTime(initialClass.endTime);
      setClassType(initialClass.classType);
      setFrequency(initialClass.frequency);
      setGroupLabel(initialClass.groupLabel);
      setLocationId(initialClass.locationId ?? "");
      setRoomOrObs(initialClass.roomOrObs);
      setProfessorOverride(initialClass.professorOverride ?? "");
    } else {
      setSubjectId(subjects[0]?.id ?? "");
      setDayOfWeek(defaultDayOfWeek);
      setStartTime("08:00");
      setEndTime("10:00");
      setClassType("theory");
      setFrequency("weekly");
      setGroupLabel("TODOS");
      setLocationId("");
      setRoomOrObs("Sala de aula");
      setProfessorOverride("");
    }
    setError(null);
    setConfirmDelete(false);
  }, [open, initialClass, defaultDayOfWeek, subjects]);

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setError(null);
    if (!subjectId) {
      setError("Cadastre ou selecione uma disciplina primeiro.");
      return;
    }
    if (endTime <= startTime) {
      setError("O horário final deve ser maior que o horário inicial.");
      return;
    }

    setSubmitting(true);
    try {
      await onSave({
        id: initialClass?.id,
        semesterId,
        subjectId,
        locationId: locationId || null,
        dayOfWeek,
        startTime,
        endTime,
        classType,
        groupLabel: groupLabel.trim() || "TODOS",
        frequency,
        roomOrObs: roomOrObs.trim() || "Sala de aula",
        professorOverride: professorOverride.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(formatErrorMessage(err, "Erro ao salvar aula."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (): Promise<void> => {
    if (!initialClass || !onDelete) return;
    setError(null);
    setSubmitting(true);
    try {
      await onDelete(initialClass.id);
      onClose();
    } catch (err) {
      setError(formatErrorMessage(err, "Erro ao excluir aula."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={initialClass ? "Editar aula" : "Nova aula na grade"}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-md">
        {error ? (
          <p role="alert" className="px-md py-sm rounded-md bg-error-container text-error font-body text-body-md">
            {error}
          </p>
        ) : null}

        {subjects.length === 0 ? (
          <p role="status" className="px-md py-sm rounded-md bg-warning-container border border-outline text-warning font-body text-body-md">
            Cadastre ao menos uma disciplina na aba Estudos antes de criar uma aula.
          </p>
        ) : null}

        <div className="flex flex-col gap-xs">
          <label htmlFor="cls-subject" className="font-label text-label-md text-on-surface">
            Disciplina
          </label>
          <select
            id="cls-subject"
            value={subjectId}
            disabled={subjects.length === 0}
            onChange={(e) => setSubjectId(e.target.value)}
            className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none disabled:opacity-50"
          >
            {subjects.length === 0 ? (
              <option value="">Nenhuma disciplina cadastrada</option>
            ) : (
              subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-sm">
          <div className="flex flex-col gap-xs">
            <label htmlFor="cls-day" className="font-label text-label-md text-on-surface">
              Dia da semana
            </label>
            <select
              id="cls-day"
              value={dayOfWeek}
              onChange={(e) => setDayOfWeek(Number(e.target.value) as DayOfWeek)}
              className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
            >
              <option value={1}>Segunda-feira</option>
              <option value={2}>Terça-feira</option>
              <option value={3}>Quarta-feira</option>
              <option value={4}>Quinta-feira</option>
              <option value={5}>Sexta-feira</option>
            </select>
          </div>

          <div className="flex flex-col gap-xs">
            <label htmlFor="cls-type" className="font-label text-label-md text-on-surface">
              Tipo
            </label>
            <select
              id="cls-type"
              value={classType}
              onChange={(e) => {
                const nextType = e.target.value as ClassType;
                setClassType(nextType);
                if (nextType === "theory") {
                  setLocationId("");
                }
              }}
              className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="theory">Teórica</option>
              <option value="practice">Prática</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-sm">
          <div className="flex flex-col gap-xs">
            <label htmlFor="cls-start" className="font-label text-label-md text-on-surface">
              Início
            </label>
            <input
              id="cls-start"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              required
              className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-xs">
            <label htmlFor="cls-end" className="font-label text-label-md text-on-surface">
              Término
            </label>
            <input
              id="cls-end"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              required
              className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-sm">
          <div className="flex flex-col gap-xs">
            <label htmlFor="cls-freq" className="font-label text-label-md text-on-surface">
              Frequência
            </label>
            <select
              id="cls-freq"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as ClassFrequency)}
              className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="weekly">Semanal</option>
              <option value="week_a">Quinzenal (Semana A)</option>
              <option value="week_b">Quinzenal (Semana B)</option>
            </select>
          </div>

          <div className="flex flex-col gap-xs">
            <label htmlFor="cls-group" className="font-label text-label-md text-on-surface">
              Grupo / Turma
            </label>
            <input
              id="cls-group"
              type="text"
              value={groupLabel}
              onChange={(e) => setGroupLabel(e.target.value)}
              placeholder="Ex.: SUBGRUPO 3/4"
              className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col gap-xs">
          <label htmlFor="cls-location" className="font-label text-label-md text-on-surface">
            Local de prática vinculado (opcional)
          </label>
          <select
            id="cls-location"
            value={locationId}
            disabled={classType === "theory"}
            onChange={(e) => {
              const nextId = e.target.value;
              const prevLocName = locations.find((l) => l.id === locationId)?.name;
              setLocationId(nextId);
              const found = locations.find((l) => l.id === nextId);
              const trimmedObs = roomOrObs.trim();
              if (
                found &&
                (trimmedObs.length === 0 ||
                  trimmedObs === "Sala de aula" ||
                  (prevLocName && trimmedObs === prevLocName))
              ) {
                setRoomOrObs(found.name);
              }
            }}
            className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none disabled:opacity-50"
          >
            <option value="">Nenhum (usar sala de aula / observação)</option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-sm">
          <div className="flex flex-col gap-xs">
            <label htmlFor="cls-room" className="font-label text-label-md text-on-surface">
              Sala ou observação
            </label>
            <input
              id="cls-room"
              type="text"
              value={roomOrObs}
              onChange={(e) => setRoomOrObs(e.target.value)}
              placeholder="Ex.: Sala 204"
              className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-xs">
            <label htmlFor="cls-prof" className="font-label text-label-md text-on-surface">
              Professor(a) (opcional)
            </label>
            <input
              id="cls-prof"
              type="text"
              value={professorOverride}
              onChange={(e) => setProfessorOverride(e.target.value)}
              placeholder="Padrão da disciplina"
              className="w-full px-md py-sm bg-surface-card border border-outline rounded-md font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center gap-sm pt-xs">
          {initialClass && onDelete ? (
            confirmDelete ? (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDelete()}
                className="inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-error text-on-error rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 disabled:opacity-45"
              >
                <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Confirmar exclusão</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center justify-center gap-xs px-md py-sm min-h-[40px] bg-error-container text-error rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 disabled:opacity-45"
              >
                <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Excluir</span>
              </button>
            )
          ) : null}
          <button
            type="submit"
            disabled={submitting || subjects.length === 0}
            className="flex-1 inline-flex items-center justify-center px-page-margin py-sm min-h-[40px] bg-primary text-on-primary rounded-md font-label text-body-medium transition-opacity duration-120 ease-out hover:opacity-90 disabled:opacity-45"
          >
            {submitting ? "Salvando..." : initialClass ? "Salvar alterações" : "Adicionar aula"}
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}
