import {
  LEGAL_CONTROLLER,
  LEGAL_DOCUMENTS,
  formatLegalVersion,
  type LegalDocumentId,
} from "../lib/legalDocuments";
import { ModalSheet } from "./ModalSheet";

/** Sections of a legal document plus the version and contact footer. */
export function LegalDocumentBody({ documentId }: { documentId: LegalDocumentId }) {
  const doc = LEGAL_DOCUMENTS[documentId];

  return (
    <article className="flex flex-col gap-md">
      {doc.sections.map((section) => (
        <section key={section.heading} className="flex flex-col gap-xs">
          <h3 className="font-title text-title-md text-on-surface">{section.heading}</h3>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph} className="font-body text-body-md text-on-surface-secondary text-pretty">
              {paragraph}
            </p>
          ))}
        </section>
      ))}
      <p className="pt-sm border-t border-outline font-label text-label-sm text-on-surface-secondary">
        Versão de {formatLegalVersion()}. Contato:{" "}
        <a className="text-primary underline" href={`mailto:${LEGAL_CONTROLLER.email}`}>
          {LEGAL_CONTROLLER.email}
        </a>
      </p>
    </article>
  );
}

interface LegalDocumentModalProps {
  documentId: LegalDocumentId | null;
  onClose: () => void;
}

export function LegalDocumentModal({ documentId, onClose }: LegalDocumentModalProps) {
  return (
    <ModalSheet
      open={documentId !== null}
      onClose={onClose}
      title={documentId ? LEGAL_DOCUMENTS[documentId].title : ""}
    >
      {documentId ? <LegalDocumentBody documentId={documentId} /> : null}
    </ModalSheet>
  );
}
