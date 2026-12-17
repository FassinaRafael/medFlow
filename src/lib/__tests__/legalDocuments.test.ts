import { describe, expect, it } from "vitest";
import {
  LEGAL_CONTROLLER,
  LEGAL_DOCUMENTS,
  LEGAL_VERSION,
  buildTermsAcceptanceMetadata,
  formatLegalVersion,
} from "../legalDocuments";

describe("legalDocuments", () => {
  it("exposes terms and privacy with non-empty sections", () => {
    for (const doc of Object.values(LEGAL_DOCUMENTS)) {
      expect(doc.sections.length).toBeGreaterThan(0);
      for (const section of doc.sections) {
        expect(section.heading.trim()).not.toBe("");
        expect(section.paragraphs.length).toBeGreaterThan(0);
      }
    }
  });

  it("names the controller and a contact channel in the privacy policy (LGPD)", () => {
    const text = LEGAL_DOCUMENTS.privacy.sections.flatMap((s) => s.paragraphs).join(" ");
    expect(text).toContain(LEGAL_CONTROLLER.name);
    expect(text).toContain(LEGAL_CONTROLLER.email);
    expect(text).toMatch(/LGPD/);
    expect(text).toMatch(/exclusão/);
  });

  it("formats the version as a pt-BR date", () => {
    expect(formatLegalVersion("2026-12-17")).toBe("17/12/2026");
    expect(formatLegalVersion()).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
  });

  it("builds the sign-up consent metadata with version and timestamp", () => {
    const at = new Date("2026-12-17T16:50:00.000Z");
    expect(buildTermsAcceptanceMetadata(at)).toEqual({
      terms_version: LEGAL_VERSION,
      terms_accepted_at: "2026-12-17T16:50:00.000Z",
    });
  });
});
