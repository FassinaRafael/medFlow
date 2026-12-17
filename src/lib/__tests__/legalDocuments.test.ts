import { describe, expect, it } from "vitest";
import {
  LEGAL_CONTROLLER,
  LEGAL_DOCUMENTS,
  LEGAL_VERSION,
  buildTermsAcceptanceMetadata,
  getTermsAcceptanceStatus,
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

  it("asks accounts without a stored version to accept the terms", () => {
    expect(getTermsAcceptanceStatus(undefined)).toBe("never-accepted");
    expect(getTermsAcceptanceStatus(null)).toBe("never-accepted");
    expect(getTermsAcceptanceStatus({})).toBe("never-accepted");
    expect(getTermsAcceptanceStatus({ terms_version: "" })).toBe("never-accepted");
    expect(getTermsAcceptanceStatus({ terms_version: 20261217 })).toBe("never-accepted");
  });

  it("asks again only when the accepted version is older than the current one", () => {
    expect(getTermsAcceptanceStatus({ terms_version: "2026-12-17" }, "2026-12-17")).toBe("accepted");
    expect(getTermsAcceptanceStatus({ terms_version: "2026-12-17" }, "2027-03-01")).toBe("outdated");
    expect(getTermsAcceptanceStatus({ terms_version: "2027-03-01" }, "2026-12-17")).toBe("accepted");
    expect(getTermsAcceptanceStatus(buildTermsAcceptanceMetadata(new Date()))).toBe("accepted");
  });
});
