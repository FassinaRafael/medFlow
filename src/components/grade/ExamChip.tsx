import { CalendarClock } from "lucide-react";
import type { Exam } from "../../types/domain";

export interface ExamChipProps {
  exam: Exam;
  subjectName: string | undefined;
  readOnly: boolean;
  onOpen: (exam: Exam) => void;
  size: "compact" | "comfortable";
}

/** Exam entry for the "Dia todo" row (desktop) and the selected day (mobile). */
export function ExamChip({ exam, subjectName, readOnly, onOpen, size }: ExamChipProps) {
  const label = `${subjectName ?? "Disciplina"} — ${exam.title}`;
  const meta = [exam.examTime, exam.room].filter(Boolean).join(" · ");
  const compact = size === "compact";
  const content = (
    <>
      <CalendarClock
        className={`${compact ? "w-3 h-3" : "w-4 h-4"} shrink-0 text-warning`}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 flex flex-col">
        <span
          className={`truncate text-on-surface ${
            compact ? "font-label text-[11px] leading-[14px]" : "font-body text-body-medium"
          }`}
        >
          {label}
        </span>
        {meta ? (
          <span
            className={`truncate text-warning tabular-nums ${
              compact ? "font-label text-[10px] leading-[13px]" : "font-label text-label-sm"
            }`}
          >
            {meta}
          </span>
        ) : null}
      </span>
    </>
  );
  const base = `w-full min-w-0 flex items-center text-left bg-warning-container border border-warning/30 ${
    compact ? "gap-1 rounded-sm px-1.5 py-1" : "gap-sm rounded-md px-md py-sm min-h-[44px]"
  }`;

  if (readOnly) {
    return (
      <div className={base} title={label}>
        {content}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onOpen(exam)}
      title={label}
      aria-label={`Prova: ${label}${meta ? `, ${meta}` : ""}`}
      className={`${base} transition-[opacity,transform] duration-120 ease-out hover:opacity-85 active:scale-[0.99] motion-reduce:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary`}
    >
      {content}
    </button>
  );
}
