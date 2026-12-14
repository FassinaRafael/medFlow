import { Plus } from "lucide-react";
import { formatShortPtDate } from "../lib/dateUtils";
import type { ExamReadiness, ExamTopicReadiness } from "../lib/studyEngine";

interface ExamTopicsReadinessProps {
  readiness: ExamReadiness;
  todayKey: string;
  onAddTopic?: () => void;
}

function statusChip(item: ExamTopicReadiness, todayKey: string): { label: string; className: string } {
  if (item.status === "overdue") {
    return {
      label:
        item.overdueReviews === 1 ? "1 revisão atrasada" : `${item.overdueReviews} revisões atrasadas`,
      className: "bg-warning-container text-warning",
    };
  }
  if (item.status === "ready") {
    return { label: "Pronto para a prova", className: "bg-primary-container text-on-primary-container" };
  }
  if (item.nextDueDate === todayKey) {
    return { label: "Revisar hoje", className: "bg-warning-container text-warning" };
  }
  if (item.totalReviews === 0) {
    return { label: "Sem revisões agendadas", className: "bg-surface-subtle text-on-surface-secondary" };
  }
  if (item.reviewsBeforeExam === 0) {
    return { label: "Revisões após a prova", className: "bg-surface-subtle text-on-surface-secondary" };
  }
  const progress = `${item.completedBeforeExam}/${item.reviewsBeforeExam} revisões`;
  return {
    label: item.nextDueDate ? `${progress} · próxima ${formatShortPtDate(item.nextDueDate)}` : progress,
    className: "bg-surface-subtle text-on-surface-secondary",
  };
}

/** Topics of the exam's subject with their spaced-review status, overdue first. */
export function ExamTopicsReadiness({ readiness, todayKey, onAddTopic }: ExamTopicsReadinessProps) {
  return (
    <section aria-labelledby="exam-topics-title" className="flex flex-col gap-sm">
      <div className="flex items-center justify-between gap-sm flex-wrap">
        <div className="flex items-baseline gap-sm flex-wrap">
          <h3 id="exam-topics-title" className="font-title text-title-md text-on-surface">
            Temas para a prova
          </h3>
          {readiness.totalTopics > 0 ? (
            <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
              {readiness.readyTopics} de {readiness.totalTopics}{" "}
              {readiness.totalTopics === 1 ? "tema pronto" : "temas prontos"}
              {readiness.reviewsBeforeExam > 0
                ? ` · ${readiness.completedReviewsBeforeExam}/${readiness.reviewsBeforeExam} revisões feitas`
                : ""}
            </span>
          ) : null}
        </div>
        {onAddTopic ? (
          <button
            type="button"
            onClick={onAddTopic}
            className="inline-flex items-center gap-xs px-sm py-xs min-h-[32px] rounded-md bg-primary-container text-primary font-label text-label-sm hover:opacity-85 shrink-0"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Tema</span>
          </button>
        ) : null}
      </div>

      {readiness.totalTopics === 0 ? (
        <p className="px-md py-sm rounded-md bg-surface-subtle border border-outline font-body text-body-md text-on-surface-secondary text-pretty">
          Nenhum tema vinculado a esta prova ou registrado nesta disciplina até a data da prova.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-outline/60 border border-outline rounded-md bg-surface-card">
          {readiness.topics.map((item) => {
            const chip = statusChip(item, todayKey);
            return (
              <li key={item.topic.id} className="px-md py-sm flex items-center justify-between gap-sm">
                <div className="min-w-0 flex flex-col">
                  <span className="font-body text-body-md text-on-surface truncate">{item.topic.title}</span>
                  <span className="font-label text-label-sm text-on-surface-secondary tabular-nums">
                    Estudado em {formatShortPtDate(item.topic.studiedAt)}
                    {item.topic.examId ? " · Vinculado à prova" : ""}
                  </span>
                </div>
                <span
                  className={`shrink-0 inline-flex items-center px-sm py-xxs rounded-full font-label text-label-sm tabular-nums ${chip.className}`}
                >
                  {chip.label}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
