import { describe, expect, it } from "vitest";
import {
  computePracticeTabCounts,
  filterPracticeNotes,
  formatPracticeWhen,
  groupNotesByPracticeDay,
  debriefKey,
  isNeedsReview,
  isResearchPending,
  noteDayKey,
  resolvePracticeCardLayout,
  selectDebriefPrompt,
  practiceForQuickCapture,
  resolveActiveNote,
  selectFeaturedPractice,
} from "../practiceTabEngine";
import type { ClassSession, DayOfWeek, FieldNote } from "../../types/domain";

function practice(
  id: string,
  dayOfWeek: DayOfWeek,
  startTime: string,
  endTime: string,
): ClassSession {
  return {
    id,
    semesterId: "sem-1",
    subjectId: "sub-a",
    locationId: "loc-1",
    dayOfWeek,
    startTime,
    endTime,
    classType: "practice",
    groupLabel: "G1",
    frequency: "weekly",
    roomOrObs: "",
  };
}

function note(id: string, createdAt: Date, extra: Partial<FieldNote> = {}): FieldNote {
  return {
    id,
    semesterId: "sem-1",
    subjectId: null,
    locationId: "loc-1",
    title: `Nota ${id}`,
    content: "",
    tags: [],
    researchLater: false,
    createdAt: createdAt.toISOString(),
    ...extra,
  };
}

// 2026-12-07 is a Monday.
const monday = (h: number, m = 0): Date => new Date(2026, 11, 7, h, m);

describe("selectFeaturedPractice", () => {
  const classes = [practice("p1", 1, "14:00", "18:00")];

  it("returns today's practice as ongoing while it runs", () => {
    expect(selectFeaturedPractice(classes, monday(15), "week_a")).toMatchObject({
      dateKey: "2026-12-07",
      isToday: true,
      status: "ongoing",
    });
  });

  it("keeps today's practice after it ended, until midnight", () => {
    const result = selectFeaturedPractice(classes, monday(19), "week_a");
    expect(result?.classSession.id).toBe("p1");
    expect(result).toMatchObject({ isToday: true, status: "ended" });
  });

  it("prefers a later practice today over one that ended", () => {
    const two = [...classes, practice("p2", 1, "20:00", "22:00")];
    expect(selectFeaturedPractice(two, monday(19), "week_a")).toMatchObject({
      classSession: { id: "p2" },
      status: "upcoming",
      isToday: true,
    });
  });

  it("is upcoming before it starts", () => {
    expect(selectFeaturedPractice(classes, monday(9), "week_a")?.status).toBe("upcoming");
  });

  it("falls back to the next weekday practice on weekends", () => {
    const saturday = new Date(2026, 11, 12, 10, 0);
    expect(selectFeaturedPractice(classes, saturday, "week_a")).toMatchObject({
      dateKey: "2026-12-14",
      isToday: false,
      status: "upcoming",
    });
  });

  it("returns null without practice classes", () => {
    expect(selectFeaturedPractice([], monday(10), "week_a")).toBeNull();
  });
});

describe("formatPracticeWhen", () => {
  const p = practice("p1", 1, "14:00", "18:00");

  it("describes each status", () => {
    expect(
      formatPracticeWhen({ classSession: p, dateKey: "2026-12-07", isToday: true, status: "ongoing" }, monday(15)),
    ).toBe("Agora · até 18:00");
    expect(
      formatPracticeWhen({ classSession: p, dateKey: "2026-12-07", isToday: true, status: "upcoming" }, monday(9)),
    ).toBe("Hoje · 14:00–18:00");
    expect(
      formatPracticeWhen({ classSession: p, dateKey: "2026-12-07", isToday: true, status: "ended" }, monday(19)),
    ).toBe("Hoje, encerrada");
    expect(
      formatPracticeWhen({ classSession: p, dateKey: "2026-12-08", isToday: false, status: "upcoming" }, monday(19)),
    ).toBe("Amanhã · 14:00–18:00");
    expect(
      formatPracticeWhen({ classSession: p, dateKey: "2026-12-11", isToday: false, status: "upcoming" }, monday(19)),
    ).toBe("Sex, 11 Dez · 14:00–18:00");
  });
});

describe("groupNotesByPracticeDay", () => {
  const names = new Map([["loc-1", "Hospital X"]]);

  it("groups by local day and location, newest first", () => {
    const groups = groupNotesByPracticeDay(
      [
        note("a", monday(9)),
        note("b", monday(17)),
        note("c", new Date(2026, 11, 4, 10, 0)),
      ],
      names,
    );
    expect(groups.map((g) => g.label)).toEqual([
      "Seg, 07 Dez · Hospital X · 2 notas",
      "Sex, 04 Dez · Hospital X · 1 nota",
    ]);
    expect(groups[0].notes.map((n) => n.id)).toEqual(["b", "a"]);
  });

  it("uses the local day for late-night notes", () => {
    const [group] = groupNotesByPracticeDay([note("late", monday(23, 30))], names);
    expect(group.dateKey).toBe("2026-12-07");
  });

  it("labels missing or deleted locations as Sem local", () => {
    const groups = groupNotesByPracticeDay(
      [note("x", monday(9), { locationId: "gone" }), note("y", monday(10), { locationId: null })],
      names,
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe("Seg, 07 Dez · Sem local · 2 notas");
  });
});

describe("filterPracticeNotes", () => {
  const names = new Map([
    ["loc-1", "Hospital X"],
    ["loc-2", "UBS Centro"],
  ]);
  const notes = [
    note("a", monday(9), { title: "Asma", tags: ["conduta"] }),
    note("b", monday(10), { locationId: "loc-2", semesterId: "sem-2" }),
  ];

  it("filters by semester, location and query, newest first", () => {
    expect(filterPracticeNotes(notes, { semesterId: "all", locationId: "all", query: "" }).map((n) => n.id)).toEqual(["b", "a"]);
    expect(filterPracticeNotes(notes, { semesterId: "sem-1", locationId: "all", query: "" }, names).map((n) => n.id)).toEqual(["a"]);
    expect(filterPracticeNotes(notes, { semesterId: "all", locationId: "loc-2", query: "" }, names).map((n) => n.id)).toEqual(["b"]);
    expect(filterPracticeNotes(notes, { semesterId: "all", locationId: "all", query: "ubs" }, names).map((n) => n.id)).toEqual(["b"]);
    expect(filterPracticeNotes(notes, { semesterId: "all", locationId: "all", query: "CONDUTA" }, names).map((n) => n.id)).toEqual(["a"]);
  });
});

describe("isResearchPending", () => {
  it("accepts the flag or the tag", () => {
    expect(isResearchPending(note("a", monday(9), { researchLater: true }))).toBe(true);
    expect(isResearchPending(note("b", monday(9), { tags: ["pesquisar"] }))).toBe(true);
    expect(isResearchPending(note("c", monday(9)))).toBe(false);
  });
});

describe("resolveActiveNote", () => {
  const a = note("a", monday(9));
  const b = note("b", monday(10));
  const created = note("new", monday(11));

  it("keeps an explicitly selected note even when filters hide it (review finding 3)", () => {
    expect(
      resolveActiveNote({ noteId: "a", isDraft: false, notes: [a, b], filteredNotes: [b], recentlyCreated: null }),
    ).toEqual({ note: a, explicit: true });
  });

  it("uses a just-created note until the live query has it", () => {
    expect(
      resolveActiveNote({ noteId: "new", isDraft: false, notes: [a], filteredNotes: [a], recentlyCreated: created }),
    ).toEqual({ note: created, explicit: true });
  });

  it("falls back to the first listed note when the selected one was deleted (review finding 2)", () => {
    expect(
      resolveActiveNote({ noteId: "gone", isDraft: false, notes: [a, b], filteredNotes: [b, a], recentlyCreated: null }),
    ).toEqual({ note: b, explicit: false });
  });

  it("shows nothing while a draft is open", () => {
    expect(
      resolveActiveNote({ noteId: null, isDraft: true, notes: [a], filteredNotes: [a], recentlyCreated: null }),
    ).toEqual({ note: null, explicit: false });
  });
});

describe("noteDayKey", () => {
  it("prefers the practice day over the creation day", () => {
    const lateNote = note("late", new Date(2026, 11, 8, 0, 30), { practiceDate: "2026-12-07" });
    expect(noteDayKey(lateNote)).toBe("2026-12-07");
    const [group] = groupNotesByPracticeDay([lateNote], new Map([["loc-1", "Hospital X"]]));
    expect(group.dateKey).toBe("2026-12-07");
  });

  it("falls back to the local creation day", () => {
    expect(noteDayKey(note("old", monday(23, 30)))).toBe("2026-12-07");
  });
});

describe("selectDebriefPrompt", () => {
  const p = practice("p1", 1, "14:00", "18:00");
  const at19 = monday(19);
  const prompt = (classes: ClassSession[], now: Date, notes: FieldNote[] = [], dismissed: string[] = []) =>
    selectDebriefPrompt(classes, now, "week_a", notes, dismissed);

  it("prompts after today's practice ended", () => {
    expect(prompt([p], at19)).toMatchObject({ classSession: p, dateKey: "2026-12-07", status: "ended" });
  });

  it("does not prompt before the end, after a dismissal or once a summary exists for it", () => {
    expect(prompt([p], monday(15))).toBeNull();
    expect(prompt([p], at19, [], [debriefKey("p1", "2026-12-07")])).toBeNull();
    const summary = note("d", monday(19), { practiceDate: "2026-12-07", locationId: "loc-1", subjectId: "sub-a", tags: ["pratica"] });
    expect(prompt([p], at19, [summary])).toBeNull();
    expect(prompt([], at19)).toBeNull();
  });

  it("keeps prompting after quick captures taken in a break", () => {
    const quick = note("q", monday(15), { practiceDate: "2026-12-07", locationId: "loc-1", subjectId: "sub-a", needsReview: true });
    const doubt = note("r", monday(15), { practiceDate: "2026-12-07", locationId: "loc-1", subjectId: "sub-a", researchLater: true, tags: ["pesquisar"] });
    expect(prompt([p], at19, [quick, doubt])).toMatchObject({ classSession: p });
  });

  it("still prompts when the only summary of that day is from another location", () => {
    const other = note("o", monday(19), { practiceDate: "2026-12-07", locationId: "loc-2", subjectId: "sub-a", tags: ["pratica"] });
    expect(prompt([p], at19, [other])).toMatchObject({ classSession: p });
  });

  it("prompts for a morning practice while the afternoon one is still ahead", () => {
    const morning = practice("am", 1, "07:00", "12:00");
    const afternoon = { ...practice("pm", 1, "13:00", "17:00"), subjectId: "sub-b" };
    expect(prompt([morning, afternoon], monday(12, 30))).toMatchObject({ classSession: morning });
  });

  it("prompts for the morning practice once the afternoon one is done", () => {
    const morning = practice("am", 1, "07:00", "12:00");
    const afternoon = { ...practice("pm", 1, "13:00", "17:00"), subjectId: "sub-b" };
    const pmSummary = note("s", monday(18), { practiceDate: "2026-12-07", locationId: "loc-1", subjectId: "sub-b", tags: ["pratica"] });
    expect(prompt([morning, afternoon], at19)).toMatchObject({ classSession: afternoon });
    expect(prompt([morning, afternoon], at19, [pmSummary])).toMatchObject({ classSession: morning });
    expect(prompt([morning, afternoon], at19, [], [debriefKey("pm", "2026-12-07")])).toMatchObject({ classSession: morning });
  });
});

describe("practiceForQuickCapture", () => {
  const p = practice("p1", 1, "14:00", "18:00");
  const featured = (status: "ongoing" | "upcoming" | "ended", isToday = true) => ({
    classSession: p,
    dateKey: "2026-12-07",
    isToday,
    status,
  });

  it("uses today's practice while it runs or after it ended", () => {
    expect(practiceForQuickCapture(featured("ongoing"))).toBe(p);
    expect(practiceForQuickCapture(featured("ended"))).toBe(p);
  });

  it("ignores a practice that has not started yet", () => {
    expect(practiceForQuickCapture(featured("upcoming"))).toBeNull();
    expect(practiceForQuickCapture(featured("upcoming", false))).toBeNull();
    expect(practiceForQuickCapture(null)).toBeNull();
  });
});

describe("isNeedsReview", () => {
  it("reads the optional flag", () => {
    expect(isNeedsReview(note("a", monday(9), { needsReview: true }))).toBe(true);
    expect(isNeedsReview(note("b", monday(9)))).toBe(false);
  });
});

describe("Practice queue tabs and card layout", () => {
  it("filters notes by queue tab and computes counts per semester", () => {
    const notes = [
      note("n1", monday(9), { researchLater: true, tags: ["pesquisar"] }),
      note("n2", monday(10), { needsReview: true }),
      note("n3", monday(11)),
      note("other-sem", monday(12), { semesterId: "sem-2", researchLater: true, needsReview: true }),
    ];

    expect(computePracticeTabCounts(notes, "sem-1")).toEqual({
      all: 3,
      research: 1,
      toComplete: 1,
    });
    expect(computePracticeTabCounts(notes, "all")).toEqual({
      all: 4,
      research: 2,
      toComplete: 2,
    });

    expect(
      filterPracticeNotes(notes, { semesterId: "sem-1", locationId: "all", query: "", tab: "research" }).map(
        (n) => n.id,
      ),
    ).toEqual(["n1"]);
    expect(
      filterPracticeNotes(notes, { semesterId: "sem-1", locationId: "all", query: "", tab: "to_complete" }).map(
        (n) => n.id,
      ),
    ).toEqual(["n2"]);
  });

  it("picks the compact session card layout from status and debriefPending", () => {
    expect(resolvePracticeCardLayout({ status: "upcoming" }, false)).toBe("active");
    expect(resolvePracticeCardLayout({ status: "ongoing" }, true)).toBe("active");
    expect(resolvePracticeCardLayout({ status: "ended" }, true)).toBe("debrief");
    expect(resolvePracticeCardLayout({ status: "ended" }, false)).toBe("ended");
  });
});
