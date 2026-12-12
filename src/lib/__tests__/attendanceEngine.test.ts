import { describe, expect, it } from "vitest";
import {
  computeSubjectAttendanceStats,
  DEFAULT_MAX_ABSENCES,
  describeAbsenceAllowance,
  getAttendanceForOccurrence,
  getSubjectMaxAbsences,
  sortAttendanceHistory,
} from "../attendanceEngine";
import type { ClassAttendance } from "../../types/domain";

function makeRecord(overrides: Partial<ClassAttendance>): ClassAttendance {
  return {
    id: overrides.id ?? "att-1",
    semesterId: overrides.semesterId ?? "sem-1",
    subjectId: overrides.subjectId ?? "sub-1",
    classId: overrides.classId ?? "cls-1",
    dateKey: overrides.dateKey ?? "2026-08-17",
    status: overrides.status ?? "present",
    updatedAt: overrides.updatedAt ?? "2026-08-17T10:00:00.000Z",
  };
}

describe("attendanceEngine", () => {
  it("falls back to default max absences when unset or invalid", () => {
    expect(getSubjectMaxAbsences(undefined)).toBe(DEFAULT_MAX_ABSENCES);
    expect(getSubjectMaxAbsences({ maxAbsences: 0 })).toBe(DEFAULT_MAX_ABSENCES);
    expect(getSubjectMaxAbsences({ maxAbsences: 4 })).toBe(4);
  });

  it("computes neutral, warning (>=70%), and error (>=100%) states accurately", () => {
    const records: ClassAttendance[] = [
      makeRecord({ id: "1", dateKey: "2026-08-03", status: "present" }),
      makeRecord({ id: "2", dateKey: "2026-08-10", status: "absent" }),
      makeRecord({ id: "3", dateKey: "2026-08-17", status: "absent" }),
      makeRecord({ id: "4", subjectId: "sub-2", dateKey: "2026-08-17", status: "absent" }),
    ];

    const neutral = computeSubjectAttendanceStats({ id: "sub-1", maxAbsences: 6 }, records);
    expect(neutral.presences).toBe(1);
    expect(neutral.absences).toBe(2);
    expect(neutral.totalRecorded).toBe(3);
    expect(neutral.remaining).toBe(4);
    expect(neutral.usagePercent).toBe(33);
    expect(neutral.statusVariant).toBe("neutral");

    const belowThreshold = computeSubjectAttendanceStats({ id: "sub-1", maxAbsences: 3 }, records);
    expect(belowThreshold.usagePercent).toBe(67);
    expect(belowThreshold.statusVariant).toBe("neutral");

    const warning75 = computeSubjectAttendanceStats({ id: "sub-1", maxAbsences: 4 }, [
      makeRecord({ id: "a", status: "absent" }),
      makeRecord({ id: "b", status: "absent" }),
      makeRecord({ id: "c", status: "absent" }),
    ]);
    expect(warning75.usagePercent).toBe(75);
    expect(warning75.statusVariant).toBe("warning");

    const exceeded = computeSubjectAttendanceStats({ id: "sub-1", maxAbsences: 2 }, records);
    expect(exceeded.absences).toBe(2);
    expect(exceeded.remaining).toBe(0);
    expect(exceeded.usagePercent).toBe(100);
    expect(exceeded.statusVariant).toBe("error");
  });

  it("looks up occurrence status and sorts history newest-first", () => {
    const records: ClassAttendance[] = [
      makeRecord({ id: "old", classId: "c1", dateKey: "2026-08-03", status: "present", updatedAt: "2026-08-03T10:00:00Z" }),
      makeRecord({ id: "new", classId: "c1", dateKey: "2026-08-17", status: "absent", updatedAt: "2026-08-17T08:00:00Z" }),
      makeRecord({ id: "same-day-later", classId: "c2", dateKey: "2026-08-17", status: "present", updatedAt: "2026-08-17T12:00:00Z" }),
    ];

    expect(getAttendanceForOccurrence(records, "c1", "2026-08-17")).toBe("absent");
    expect(getAttendanceForOccurrence(records, "c1", "2026-08-24")).toBeNull();

    const sorted = sortAttendanceHistory(records);
    expect(sorted.map((r) => r.id)).toEqual(["same-day-later", "new", "old"]);
  });
});

describe("describeAbsenceAllowance", () => {
  it("pluralizes the remaining absences", () => {
    expect(describeAbsenceAllowance({ remaining: 4, statusVariant: "neutral" })).toBe(
      "Pode faltar mais 4 vezes",
    );
  });

  it("uses singular when one absence is left", () => {
    expect(describeAbsenceAllowance({ remaining: 1, statusVariant: "warning" })).toBe(
      "Pode faltar mais 1 vez",
    );
  });

  it("reports the limit once no absences remain", () => {
    expect(describeAbsenceAllowance({ remaining: 0, statusVariant: "error" })).toBe(
      "Limite de faltas atingido",
    );
  });
});
