/** Parses the "Tema / Conteúdo" field: one topic per line, so a list can be pasted at once. */

export const MAX_TOPICS_PER_BATCH = 30;

export interface ParsedTopicTitles {
  titles: string[];
  /** Non-empty lines shorter than 2 characters (after removing list markers). */
  tooShort: string[];
  /** Lines dropped because the same title (ignoring case) came earlier. */
  duplicates: number;
  /** Valid titles left out because the batch exceeded MAX_TOPICS_PER_BATCH. */
  overLimit: number;
}

// "- ", "• ", "* ", "1. ", "2) ", "3 - " at the start of a line.
const LIST_MARKER = /^(?:[-•*–]\s*|\d{1,2}\s*[.)]\s+|\d{1,2}\s+[-–]\s+)/;

export function parseTopicTitles(text: string): ParsedTopicTitles {
  const titles: string[] = [];
  const tooShort: string[] = [];
  const seen = new Set<string>();
  let duplicates = 0;
  let overLimit = 0;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine
      .trim()
      .replace(LIST_MARKER, "")
      .replace(/\s+/g, " ")
      .trim();
    if (line.length === 0) continue;
    if (line.length < 2) {
      tooShort.push(line);
      continue;
    }
    const key = line.toLocaleLowerCase("pt-BR");
    if (seen.has(key)) {
      duplicates += 1;
      continue;
    }
    seen.add(key);
    if (titles.length >= MAX_TOPICS_PER_BATCH) {
      overLimit += 1;
      continue;
    }
    titles.push(line);
  }

  return { titles, tooShort, duplicates, overLimit };
}
