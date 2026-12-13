import { describe, expect, it } from "vitest";
import type { PracticeLocation } from "../../types/domain";
import {
  getLocationMapsLink,
  resolveClassCardAction,
  summarizeWindowOccupancy,
  type ClassCardActionInput,
} from "../classCardEngine";

const base: ClassCardActionInput = {
  dateKey: "2026-12-15",
  todayKey: "2026-12-15",
  nowMinutes: 10 * 60,
  startTime: "08:00",
  isPractice: false,
  attendanceStatus: null,
  hasLocationLink: true,
  isReadOnly: false,
};

describe("resolveClassCardAction", () => {
  it("asks for attendance once the class started (or 15 min before) without a record", () => {
    expect(resolveClassCardAction(base)).toBe("attendance");
    expect(resolveClassCardAction({ ...base, startTime: "10:15" })).toBe("attendance");
    expect(resolveClassCardAction({ ...base, dateKey: "2026-12-14", startTime: "18:00" })).toBe(
      "attendance",
    );
  });

  it("stops asking for attendance after 7 days", () => {
    expect(resolveClassCardAction({ ...base, dateKey: "2026-12-09" })).toBe("attendance");
    expect(resolveClassCardAction({ ...base, dateKey: "2026-12-08" })).toBeNull();
    expect(resolveClassCardAction({ ...base, dateKey: "2026-12-08", isPractice: true })).toBe(
      "field_note",
    );
  });

  it("offers a field note for practices after attendance is recorded", () => {
    expect(resolveClassCardAction({ ...base, isPractice: true, attendanceStatus: "present" })).toBe(
      "field_note",
    );
    expect(resolveClassCardAction({ ...base, attendanceStatus: "present" })).toBeNull();
  });

  it("offers directions for classes later today with a location", () => {
    expect(resolveClassCardAction({ ...base, startTime: "14:00" })).toBe("directions");
    expect(resolveClassCardAction({ ...base, startTime: "14:00", hasLocationLink: false })).toBeNull();
  });

  it("shows nothing for future days or read-only semesters", () => {
    expect(resolveClassCardAction({ ...base, dateKey: "2026-12-16" })).toBeNull();
    expect(resolveClassCardAction({ ...base, isReadOnly: true })).toBeNull();
  });
});

describe("getLocationMapsLink", () => {
  const location: PracticeLocation = {
    id: "l1",
    name: "UPA Norte",
    address: "Rua A, 10",
    mapsUrl: "",
    defaultChecklist: [],
  };

  it("prefers the saved maps URL and falls back to a search", () => {
    expect(getLocationMapsLink({ ...location, mapsUrl: " https://maps.app/x " })).toBe("https://maps.app/x");
    expect(getLocationMapsLink(location)).toContain("query=UPA%20Norte%2C%20Rua%20A%2C%2010");
    expect(getLocationMapsLink({ ...location, name: "", address: "" })).toBeNull();
    expect(getLocationMapsLink(undefined)).toBeNull();
  });
});

describe("summarizeWindowOccupancy", () => {
  it("describes empty, partial and full windows", () => {
    expect(summarizeWindowOccupancy({ totalMinutes: 240, occupiedMinutes: 0, freeMinutes: 240 })).toEqual({
      percent: 0,
      label: "4h livres",
    });
    expect(summarizeWindowOccupancy({ totalMinutes: 240, occupiedMinutes: 90, freeMinutes: 150 })).toEqual({
      percent: 38,
      label: "2h30 livres de 4h",
    });
    expect(summarizeWindowOccupancy({ totalMinutes: 240, occupiedMinutes: 240, freeMinutes: 0 })).toEqual({
      percent: 100,
      label: "Janela planejada",
    });
  });
});
