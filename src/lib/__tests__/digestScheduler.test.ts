import { describe, expect, it } from "vitest";
import {
  buildDigestNotification,
  DEFAULT_DIGEST_PREFS,
  isDigestDue,
  isValidDigestTime,
  localClock,
  pickActiveSemesterId,
} from "../digestScheduler";
import type { DailyDigest } from "../reminderEngine";

// 2026-08-17 10:00 UTC = 07:00 in São Paulo (UTC-3), 06:00 in Manaus (UTC-4)
const NOW = Date.UTC(2026, 7, 17, 10, 0);

describe("localClock", () => {
  it("returns the local date and minutes for the time zone", () => {
    expect(localClock(NOW, "America/Sao_Paulo")).toEqual({
      dateKey: "2026-08-17",
      minutes: 7 * 60,
      timeZone: "America/Sao_Paulo",
    });
    expect(localClock(NOW, "America/Manaus").minutes).toBe(6 * 60);
  });

  it("rolls the date back for evenings west of UTC", () => {
    expect(localClock(Date.UTC(2026, 7, 17, 1, 30), "America/Sao_Paulo")).toMatchObject({
      dateKey: "2026-08-16",
      minutes: 22 * 60 + 30,
    });
  });

  it("falls back to São Paulo for invalid zones", () => {
    expect(localClock(NOW, "Not/AZone").timeZone).toBe("America/Sao_Paulo");
    expect(localClock(NOW, "").minutes).toBe(7 * 60);
  });
});

describe("isDigestDue", () => {
  it("is due from the chosen time until the catch-up window ends", () => {
    expect(isDigestDue(7 * 60 - 1, "07:00")).toBe(false);
    expect(isDigestDue(7 * 60, "07:00")).toBe(true);
    expect(isDigestDue(9 * 60 + 59, "07:00")).toBe(true);
    expect(isDigestDue(10 * 60, "07:00")).toBe(false);
  });

  it("never wraps past midnight", () => {
    expect(isDigestDue(23 * 60 + 50, "23:00")).toBe(true);
    expect(isDigestDue(30, "23:00")).toBe(false);
  });

  it("rejects malformed times", () => {
    expect(isValidDigestTime("07:00")).toBe(true);
    expect(isValidDigestTime("7:00")).toBe(false);
    expect(isValidDigestTime("24:00")).toBe(false);
    expect(isDigestDue(7 * 60, "7h")).toBe(false);
  });
});

describe("pickActiveSemesterId", () => {
  it("prefers the active, non-archived semester, then the newest non-archived", () => {
    expect(
      pickActiveSemesterId([
        { id: "old", is_active: false, is_archived: false, created_at: "2026-01-01T00:00:00Z" },
        { id: "act", is_active: true, is_archived: false, created_at: "2025-01-01T00:00:00Z" },
      ]),
    ).toBe("act");
    expect(
      pickActiveSemesterId([
        { id: "a", is_active: false, is_archived: false, created_at: "2026-01-01T00:00:00Z" },
        { id: "b", is_active: false, is_archived: false, created_at: "2026-06-01T00:00:00Z" },
        { id: "arch", is_active: true, is_archived: true, created_at: "2026-09-01T00:00:00Z" },
      ]),
    ).toBe("b");
    expect(pickActiveSemesterId([])).toBeNull();
  });
});

function digest(partial: Partial<DailyDigest>): DailyDigest {
  return { items: [], badgeCount: 0, signature: "", ...partial };
}

const names = (id: string): string | undefined =>
  ({ s1: "Cardiologia", s2: "Pediatria" } as Record<string, string>)[id];

describe("buildDigestNotification", () => {
  it("returns null when there is nothing to say", () => {
    expect(buildDigestNotification(digest({}), names, DEFAULT_DIGEST_PREFS)).toBeNull();
  });

  it("uses the most urgent item as title and lists the rest with the review summary", () => {
    const content = buildDigestNotification(
      digest({
        badgeCount: 4,
        items: [
          { kind: "exam", examId: "e", subjectId: "s1", title: "P1", examDate: "2026-08-18", examTime: "08:00", daysLeft: 1, overdueTopics: 0 },
          { kind: "absences", subjectId: "s2", absences: 3, maxAbsences: 4, remaining: 1, limitReached: false },
          { kind: "overdueReviews", count: 1, oldestDueDate: "2026-08-15" },
        ],
      }),
      names,
      DEFAULT_DIGEST_PREFS,
    );
    expect(content).toEqual({
      title: "Prova amanhã: Cardiologia · P1",
      body: "Pediatria: pode faltar mais 1 vez · 4 revisões pendentes (1 atrasada)",
      url: "/?tab=hoje",
      tag: "medflow-digest",
    });
  });

  it("falls back to a reviews title when only reviews are pending", () => {
    expect(buildDigestNotification(digest({ badgeCount: 1 }), names, DEFAULT_DIGEST_PREFS)).toEqual({
      title: "Revisões de hoje",
      body: "1 revisão para hoje",
      url: "/?tab=hoje",
      tag: "medflow-digest",
    });
  });

  it("drops the categories the user turned off", () => {
    const d = digest({
      badgeCount: 2,
      items: [{ kind: "absences", subjectId: "s2", absences: 4, maxAbsences: 4, remaining: 0, limitReached: true }],
    });
    expect(
      buildDigestNotification(d, names, { ...DEFAULT_DIGEST_PREFS, includeAbsences: false })?.title,
    ).toBe("Revisões de hoje");
    expect(
      buildDigestNotification(d, names, { ...DEFAULT_DIGEST_PREFS, includeAbsences: false, includeReviews: false }),
    ).toBeNull();
  });
});
