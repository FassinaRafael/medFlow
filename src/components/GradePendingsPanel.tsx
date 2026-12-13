import { useState, type DragEvent, type ReactNode } from "react";
import {
  BellRing,
  CalendarClock,
  CalendarPlus,
  Check,
  ChevronDown,
  GripVertical,
} from "lucide-react";
import { formatShortPtDate, getWeekdayShortLabel } from "../lib/dateUtils";
import type { GradePendings, PendingReviewItem } from "../lib/gradePendingsEngine";
import type { Exam, SpacedReview } from "../types/domain";

/** dataTransfer type used when dragging a review onto a free window. */
export const REVIEW_DRAG_TYPE = "application/x-medflow-review";

interface GradePendingsPanelProps {
  pendings: GradePendings;
  weekRangeLabel: string;
  isReadOnly: boolean;
  /** Enables drag and drop of reviews onto free windows (desktop). */
  canDrag: boolean;
  onToggleReview?: (reviewId: string) => void;
  onAutoSchedule?: (review: SpacedReview) => Promise<void>;
  onOpenExam: (exam: Exam) => void;
  onPlanExamPrep?: (exam: Exam) => void;
  onDragReviewStart: (reviewId: string) => void;
  onDragReviewEnd: () => void;
}

type GroupId = "unscheduled" | "scheduled" | "exams";

export function GradePendingsPanel({
  pendings,
  weekRangeLabel,
  isReadOnly,
  canDrag,
  onToggleReview,
  onAutoSchedule,
  onOpenExam,
  onPlanExamPrep,
  onDragReviewStart,
  onDragReviewEnd,
}: GradePendingsPanelProps) {
  const [collapsed, setCollapsed] = useState<Record<GroupId, boolean>>({
    unscheduled: false,
    scheduled: false,
    exams: false,
  });
  const [busyReviewId, setBusyReviewId] = useState<string | null>(null);
  const toggleGroup = (id: GroupId) => setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));

  const dragEnabled = canDrag && !isReadOnly;

  const renderReview = (item: PendingReviewItem) => {
    const { review, scheduledBlock } = item;
    const handleDragStart = (event: DragEvent<HTMLLIElement>) => {
      event.dataTransfer.setData(REVIEW_DRAG_TYPE, review.id);
      event.dataTransfer.effectAllowed = "copy";
      onDragReviewStart(review.id);
    };
    return (
      <li
        key={review.id}
        draggable={dragEnabled && !scheduledBlock}
        onDragStart={dragEnabled && !scheduledBlock ? handleDragStart : undefined}
        onDragEnd={dragEnabled && !scheduledBlock ? onDragReviewEnd : undefined}
        className={`group min-w-0 flex items-start gap-sm rounded-md px-sm py-sm border transition-colors duration-120 ease-out ${
          item.isOverdue
            ? "bg-warning-container/40 border-warning/30"
            : "bg-surface-card border-outline"
        } ${dragEnabled && !scheduledBlock ? "cursor-grab active:cursor-grabbing hover:border-primary/50" : ""}`}
      >
        <button
          type="button"
          role="checkbox"
          aria-checked={false}
          aria-label={`Concluir revisão: ${item.topicTitle}`}
          disabled={isReadOnly || !onToggleReview}
          onClick={() => onToggleReview?.(review.id)}
          className="mt-0.5 w-5 h-5 lg:w-4 lg:h-4 shrink-0 rounded-full border-2 border-warning bg-surface-card flex items-center justify-center transition-colors duration-120 ease-out hover:bg-warning-container disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Check
            className="w-2.5 h-2.5 text-warning opacity-0 group-hover:opacity-60"
            strokeWidth={2}
            aria-hidden="true"
          />
        </button>
        <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
          <span className="font-body text-body-medium text-on-surface truncate" title={item.topicTitle}>
            {item.topicTitle}
          </span>
          <span className="font-label text-label-sm text-on-surface-secondary truncate tabular-nums">
            {item.subjectName} · D+{review.intervalDays}
            {item.isOverdue ? (
              <span className="text-warning"> · atrasada desde {formatShortPtDate(review.dueDate)}</span>
            ) : (
              <> · {formatShortPtDate(review.dueDate)}</>
            )}
          </span>
          {scheduledBlock ? (
            <span className="self-start mt-[2px] px-1.5 py-[1px] rounded-full bg-primary-container text-primary font-label text-[11px] leading-[14px] tabular-nums">
              {getWeekdayShortLabel(scheduledBlock.dayOfWeek)}
              {scheduledBlock.dateKey ? ` ${formatShortPtDate(scheduledBlock.dateKey)}` : ""} ·{" "}
              {scheduledBlock.startTime}
            </span>
          ) : null}
        </div>
        {!scheduledBlock && !isReadOnly && onAutoSchedule ? (
          <button
            type="button"
            disabled={busyReviewId === review.id}
            onClick={() => {
              setBusyReviewId(review.id);
              void onAutoSchedule(review).finally(() =>
                setBusyReviewId((prev) => (prev === review.id ? null : prev)),
              );
            }}
            aria-label={`Encaixar ${item.topicTitle} na próxima janela livre`}
            title="Encaixar na próxima janela livre"
            className="shrink-0 inline-flex items-center justify-center w-10 h-10 lg:w-7 lg:h-7 rounded-md border border-outline bg-surface-card text-primary transition-colors duration-120 ease-out hover:bg-primary-container disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <CalendarPlus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        ) : null}
        {dragEnabled && !scheduledBlock ? (
          <GripVertical
            className="hidden lg:block w-3.5 h-3.5 mt-1 shrink-0 text-on-surface-muted opacity-0 group-hover:opacity-100 transition-opacity duration-120"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        ) : null}
      </li>
    );
  };

  return (
    <aside
      aria-label="Pendências da semana"
      className="min-w-0 bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col"
    >
      <header className="hidden lg:flex px-md pt-md pb-sm flex-col gap-[2px] border-b border-outline">
        <h2 className="font-title text-title-md text-on-surface">Pendências</h2>
        <p className="font-label text-label-sm text-on-surface-secondary tabular-nums">
          Semana {weekRangeLabel}
        </p>
      </header>

      <div className="flex flex-col divide-y divide-outline">
        <PanelGroup
          id="unscheduled"
          title="Sem horário"
          count={pendings.unscheduled.length}
          collapsed={collapsed.unscheduled}
          onToggle={toggleGroup}
          icon={<BellRing className="w-3.5 h-3.5 text-warning" strokeWidth={1.75} aria-hidden="true" />}
        >
          {pendings.unscheduled.length > 0 ? (
            <>
              {dragEnabled ? (
                <p className="font-label text-label-sm text-on-surface-muted text-pretty">
                  Arraste uma revisão até uma janela livre da grade.
                </p>
              ) : null}
              <ul className="flex flex-col gap-xs">{pendings.unscheduled.map(renderReview)}</ul>
            </>
          ) : (
            <EmptyLine>Nenhuma revisão sem horário nesta semana.</EmptyLine>
          )}
        </PanelGroup>

        <PanelGroup
          id="scheduled"
          title="Na grade"
          count={pendings.scheduled.length}
          collapsed={collapsed.scheduled}
          onToggle={toggleGroup}
          icon={<CalendarPlus className="w-3.5 h-3.5 text-primary" strokeWidth={1.75} aria-hidden="true" />}
        >
          {pendings.scheduled.length > 0 ? (
            <ul className="flex flex-col gap-xs">{pendings.scheduled.map(renderReview)}</ul>
          ) : (
            <EmptyLine>Nenhuma revisão encaixada ainda.</EmptyLine>
          )}
        </PanelGroup>

        <PanelGroup
          id="exams"
          title="Próximas provas"
          count={pendings.upcomingExams.length}
          collapsed={collapsed.exams}
          onToggle={toggleGroup}
          icon={<CalendarClock className="w-3.5 h-3.5 text-warning" strokeWidth={1.75} aria-hidden="true" />}
        >
          {pendings.upcomingExams.length > 0 ? (
            <ul className="flex flex-col gap-xs">
              {pendings.upcomingExams.map(({ exam, subjectName, daysUntil }) => (
                <li
                  key={exam.id}
                  className="min-w-0 flex items-center gap-sm rounded-md px-sm py-sm border border-outline bg-surface-card"
                >
                  <button
                    type="button"
                    onClick={() => onOpenExam(exam)}
                    disabled={isReadOnly}
                    className="flex-1 min-w-0 text-left flex flex-col gap-[2px] rounded-sm hover:opacity-85 disabled:cursor-default disabled:hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <span className="font-body text-body-medium text-on-surface truncate">
                      {subjectName} — {exam.title}
                    </span>
                    <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                      {formatShortPtDate(exam.examDate)}
                      {exam.examTime ? ` · ${exam.examTime}` : ""} ·{" "}
                      <span className={daysUntil <= 7 ? "text-warning" : ""}>
                        {daysUntil === 0 ? "hoje" : daysUntil === 1 ? "amanhã" : `em ${daysUntil} dias`}
                      </span>
                    </span>
                  </button>
                  {onPlanExamPrep && !isReadOnly ? (
                    <button
                      type="button"
                      onClick={() => onPlanExamPrep(exam)}
                      className="shrink-0 inline-flex items-center px-sm min-h-[40px] lg:min-h-[28px] rounded-md border border-outline bg-surface-card font-label text-label-sm text-primary transition-colors duration-120 ease-out hover:bg-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      Planejar
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyLine>Nenhuma prova cadastrada daqui para frente.</EmptyLine>
          )}
        </PanelGroup>
      </div>
    </aside>
  );
}

function EmptyLine({ children }: { children: ReactNode }) {
  return <p className="font-body text-body-md text-on-surface-secondary text-pretty">{children}</p>;
}

interface PanelGroupProps {
  id: GroupId;
  title: string;
  count: number;
  collapsed: boolean;
  onToggle: (id: GroupId) => void;
  icon: ReactNode;
  children: ReactNode;
}

function PanelGroup({ id, title, count, collapsed, onToggle, icon, children }: PanelGroupProps) {
  const contentId = `grade-pendings-${id}`;
  return (
    <section className="px-md py-sm flex flex-col gap-sm">
      <button
        type="button"
        onClick={() => onToggle(id)}
        aria-expanded={!collapsed}
        aria-controls={contentId}
        className="w-full min-h-[40px] lg:min-h-[28px] flex items-center gap-xs text-left rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-on-surface-secondary transition-transform duration-120 ease-out ${
            collapsed ? "-rotate-90" : ""
          }`}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        {icon}
        <span className="flex-1 font-label text-label-sm uppercase tracking-wider text-on-surface-secondary">
          {title}
        </span>
        <span className="min-w-5 h-5 px-1.5 inline-flex items-center justify-center rounded-full bg-surface-subtle font-label text-label-sm text-on-surface-secondary tabular-nums">
          {count}
        </span>
      </button>
      {collapsed ? null : (
        <div id={contentId} className="flex flex-col gap-sm">
          {children}
        </div>
      )}
    </section>
  );
}
