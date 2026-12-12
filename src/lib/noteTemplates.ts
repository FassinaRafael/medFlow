export type NoteTemplateId = "anamnesis" | "soap" | "procedure" | "question";

export interface NoteTemplate {
  id: NoteTemplateId;
  label: string;
  body: string;
}

/** Clinical note structures (pt-BR). Field labels only: no patient identifiers. */
export const NOTE_TEMPLATES: ReadonlyArray<NoteTemplate> = [
  {
    id: "anamnesis",
    label: "Anamnese",
    body: [
      "QP:",
      "HDA:",
      "Antecedentes pessoais:",
      "Medicações em uso:",
      "Alergias:",
      "Hábitos de vida:",
      "Antecedentes familiares:",
      "Exame físico:",
      "Hipóteses diagnósticas:",
      "Conduta:",
    ].join("\n"),
  },
  {
    id: "soap",
    label: "SOAP",
    body: ["S (Subjetivo):", "O (Objetivo):", "A (Avaliação):", "P (Plano):"].join("\n"),
  },
  {
    id: "procedure",
    label: "Procedimento",
    body: [
      "Procedimento:",
      "Indicação:",
      "Material:",
      "Técnica (passo a passo):",
      "Cuidados e complicações:",
      "O que aprendi:",
    ].join("\n"),
  },
  {
    id: "question",
    label: "Dúvida",
    body: ["Dúvida:", "O que a preceptoria orientou:", "O que pesquisar:", "Fonte consultada:"].join(
      "\n",
    ),
  },
];

/**
 * Inserts a template into the note content: replaces empty content, appends after
 * existing text, and does nothing if that structure is already there.
 */
export function applyNoteTemplate(content: string, template: NoteTemplate): string {
  const current = content.trimEnd();
  if (current.length === 0) return template.body;
  if (current.includes(template.body)) return content;
  return `${current}\n\n${template.body}`;
}
