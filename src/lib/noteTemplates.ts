export type NoteTemplateId = "anamnesis" | "soap" | "procedure" | "question";

export interface NoteTemplate {
  id: NoteTemplateId;
  label: string;
  body: string;
}

/** "Label: " lines, so the caret lands ready to type after each label. */
function fields(labels: string[]): string {
  return labels.map((label) => `${label}: `).join("\n");
}

/** Clinical note structures (pt-BR). Field labels only: no patient identifiers. */
export const NOTE_TEMPLATES: ReadonlyArray<NoteTemplate> = [
  {
    id: "anamnesis",
    label: "Anamnese",
    body: fields([
      "QP",
      "HDA",
      "Antecedentes pessoais",
      "Medicações em uso",
      "Alergias",
      "Hábitos de vida",
      "Antecedentes familiares",
      "Exame físico",
      "Hipóteses diagnósticas",
      "Conduta",
    ]),
  },
  {
    id: "soap",
    label: "SOAP",
    body: fields(["S (Subjetivo)", "O (Objetivo)", "A (Avaliação)", "P (Plano)"]),
  },
  {
    id: "procedure",
    label: "Procedimento",
    body: fields([
      "Procedimento",
      "Indicação",
      "Material",
      "Técnica (passo a passo)",
      "Cuidados e complicações",
      "O que aprendi",
    ]),
  },
  {
    id: "question",
    label: "Dúvida",
    body: fields(["Dúvida", "O que a preceptoria orientou", "O que pesquisar", "Fonte consultada"]),
  },
];

export interface TemplateInsertion {
  content: string;
  /** Caret position right after the first label of the inserted (or existing) template. */
  caret: number;
}

/**
 * Inserts a template into the note content: replaces empty content, appends after
 * existing text, and does nothing if that structure is already there.
 */
export function insertNoteTemplate(content: string, template: NoteTemplate): TemplateInsertion {
  const firstLineLength = template.body.split("\n")[0].length;
  const current = content.trimEnd();
  if (current.length === 0) {
    return { content: template.body, caret: firstLineLength };
  }
  // Saved content is trimmed, so compare without the trailing space of the last label.
  const existingAt = current.indexOf(template.body.trimEnd());
  if (existingAt >= 0) {
    return { content, caret: existingAt + firstLineLength };
  }
  const prefix = `${current}\n\n`;
  return { content: `${prefix}${template.body}`, caret: prefix.length + firstLineLength };
}

export function applyNoteTemplate(content: string, template: NoteTemplate): string {
  return insertNoteTemplate(content, template).content;
}
