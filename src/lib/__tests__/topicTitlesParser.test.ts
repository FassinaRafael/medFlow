import { describe, expect, it } from "vitest";
import { MAX_TOPICS_PER_BATCH, parseTopicTitles } from "../topicTitlesParser";

describe("parseTopicTitles", () => {
  it("reads one topic per line, trimming blanks", () => {
    expect(parseTopicTitles("  Sepse \n\n Choque cardiogênico\r\n")).toEqual({
      titles: ["Sepse", "Choque cardiogênico"],
      tooShort: [],
      duplicates: 0,
      overLimit: 0,
    });
  });

  it("keeps a single line as a single topic", () => {
    expect(parseTopicTitles("Abdome Agudo Perfurativo").titles).toEqual([
      "Abdome Agudo Perfurativo",
    ]);
  });

  it("strips list markers pasted from notes", () => {
    const text = [
      "- Sepse",
      "• IAM",
      "* AVC",
      "1. DPOC",
      "2) Asma",
      "3 - Pneumonia",
    ].join("\n");
    expect(parseTopicTitles(text).titles).toEqual([
      "Sepse",
      "IAM",
      "AVC",
      "DPOC",
      "Asma",
      "Pneumonia",
    ]);
  });

  it("keeps numbers that are part of the title", () => {
    expect(
      parseTopicTitles("2026 diretrizes de sepse\nDiabetes tipo 2").titles,
    ).toEqual(["2026 diretrizes de sepse", "Diabetes tipo 2"]);
  });

  it("collapses inner whitespace and drops case-insensitive duplicates", () => {
    const result = parseTopicTitles(
      "Sepse   grave\nsepse grave\nSEPSE GRAVE\nIAM",
    );
    expect(result.titles).toEqual(["Sepse grave", "IAM"]);
    expect(result.duplicates).toBe(2);
  });

  it("reports lines too short to be a topic", () => {
    const result = parseTopicTitles("A\n-\nSepse");
    expect(result.titles).toEqual(["Sepse"]);
    expect(result.tooShort).toEqual(["A"]);
  });

  it("caps the batch size", () => {
    const text = Array.from(
      { length: MAX_TOPICS_PER_BATCH + 3 },
      (_, i) => `Tema ${i + 1}`,
    ).join("\n");
    const result = parseTopicTitles(text);
    expect(result.titles).toHaveLength(MAX_TOPICS_PER_BATCH);
    expect(result.overLimit).toBe(3);
  });
});
