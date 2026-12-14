import { formatShortPtDate } from "./dateUtils";
import type { FieldNotePayload } from "./fieldNoteDraft";
import { DEBRIEF_SUMMARY_TAG } from "./practiceTabEngine";

const MAX_TITLE = 120;

export interface DebriefInput {
  saw: string;
  did: string;
  research: string;
  dateKey: string;
  semesterId: string;
  subjectId: string | null;
  locationId: string | null;
  locationName?: string;
}

export interface QuickNoteContext {
  dateKey: string;
  semesterId: string;
  subjectId: string | null;
  locationId: string | null;
}

function capTitle(text: string): string {
  return text.length > MAX_TITLE ? `${text.slice(0, MAX_TITLE - 1).trimEnd()}…`.slice(0, MAX_TITLE) : text;
}

/** One doubt per line, without bullets ("-", "•", "*") or numbering ("1.", "2)"). */
export function parseDoubtLines(text: string): string[] {
  return text
    .split("\n")
    .map((line) =>
      line
        .trim()
        .replace(/^([-•*]|\d+[.)])\s*/, "")
        .trim(),
    )
    .filter((line) => line.length > 0);
}

/**
 * Notes from a post-practice debrief: a summary ("O que eu vi" / "O que eu fiz") when either
 * has text, then one #pesquisar note per doubt so each can become its own study topic.
 */
export function buildDebriefNotes(input: DebriefInput): FieldNotePayload[] {
  const shared = {
    semesterId: input.semesterId,
    subjectId: input.subjectId,
    locationId: input.locationId,
    practiceDate: input.dateKey,
    needsReview: false,
  };
  const notes: FieldNotePayload[] = [];

  const sections = [
    ["O que eu vi", input.saw.trim()],
    ["O que eu fiz", input.did.trim()],
  ].filter(([, text]) => text.length > 0);
  if (sections.length > 0) {
    const place = input.locationName ? ` · ${input.locationName}` : "";
    notes.push({
      ...shared,
      title: `Prática de ${formatShortPtDate(input.dateKey)}${place}`,
      content: sections.map(([heading, text]) => `## ${heading}\n${text}`).join("\n\n"),
      tags: [DEBRIEF_SUMMARY_TAG],
      researchLater: false,
    });
  }

  for (const doubt of parseDoubtLines(input.research)) {
    // A one-character line ("?", "K") is still a doubt, but a note title needs 2+ characters.
    const title = capTitle(doubt.length < 2 ? `Dúvida: ${doubt}` : doubt);
    notes.push({
      ...shared,
      title,
      content: title === doubt || doubt.length < 2 ? "" : doubt,
      tags: ["pesquisar"],
      researchLater: true,
    });
  }

  return notes;
}

/** A capture typed in a break: plain ones go to "Para completar", doubts to "A pesquisar". */
export function buildQuickNote(
  text: string,
  isDoubt: boolean,
  ctx: QuickNoteContext,
): FieldNotePayload | null {
  const content = text.trim();
  if (!content) return null;
  const [firstRaw = "", ...rest] = content.split("\n");
  const firstLine = firstRaw.trim();
  const usesFirstLine = firstLine.length >= 2 && capTitle(firstLine) === firstLine;
  return {
    semesterId: ctx.semesterId,
    subjectId: ctx.subjectId,
    locationId: ctx.locationId,
    title:
      firstLine.length >= 2 ? capTitle(firstLine) : `Nota rápida de ${formatShortPtDate(ctx.dateKey)}`,
    // The first line is already the title; keep the whole text when the title can't hold it.
    content: usesFirstLine ? rest.join("\n").trim() : content,
    tags: isDoubt ? ["pesquisar"] : [],
    researchLater: isDoubt,
    practiceDate: ctx.dateKey,
    needsReview: !isDoubt,
  };
}
