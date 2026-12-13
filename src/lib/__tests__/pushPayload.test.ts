import { describe, expect, it } from "vitest";
import {
  DEFAULT_PUSH_CONTENT,
  isPushNavigateMessage,
  parsePushPayload,
  PUSH_NAVIGATE_MESSAGE,
  resolveTabFromUrl,
  sanitizePushUrl,
  urlBase64ToUint8Array,
} from "../pushPayload";

describe("parsePushPayload", () => {
  it("falls back to default content for empty or non-object payloads", () => {
    expect(parsePushPayload(null)).toEqual(DEFAULT_PUSH_CONTENT);
    expect(parsePushPayload("")).toEqual(DEFAULT_PUSH_CONTENT);
    expect(parsePushPayload("42")).toEqual(DEFAULT_PUSH_CONTENT);
  });

  it("uses plain text payloads as the body", () => {
    expect(parsePushPayload("Revise hoje")).toEqual({ ...DEFAULT_PUSH_CONTENT, body: "Revise hoje" });
  });

  it("reads JSON fields and fills the missing ones", () => {
    expect(
      parsePushPayload(JSON.stringify({ title: " Prova amanhã ", body: "Cardiologia · P1", url: "/?tab=estudos" })),
    ).toEqual({ title: "Prova amanhã", body: "Cardiologia · P1", url: "/?tab=estudos", tag: "medflow" });
  });

  it("truncates long text", () => {
    const content = parsePushPayload(JSON.stringify({ title: "x".repeat(200) }));
    expect(content.title).toHaveLength(80);
    expect(content.title.endsWith("…")).toBe(true);
  });
});

describe("sanitizePushUrl", () => {
  it("keeps same-origin paths and rejects everything else", () => {
    expect(sanitizePushUrl("/?tab=estudos")).toBe("/?tab=estudos");
    expect(sanitizePushUrl("https://evil.example")).toBe("/");
    expect(sanitizePushUrl("//evil.example")).toBe("/");
    expect(sanitizePushUrl("/\\evil.example")).toBe("/");
    expect(sanitizePushUrl(undefined)).toBe("/");
  });
});

describe("resolveTabFromUrl", () => {
  it("returns known tabs only", () => {
    expect(resolveTabFromUrl("/?tab=estudos")).toBe("estudos");
    expect(resolveTabFromUrl("https://app.example/?tab=grade")).toBe("grade");
    expect(resolveTabFromUrl("/?tab=admin")).toBeNull();
    expect(resolveTabFromUrl("/")).toBeNull();
  });
});

describe("isPushNavigateMessage", () => {
  it("recognizes worker navigation messages", () => {
    expect(isPushNavigateMessage({ type: PUSH_NAVIGATE_MESSAGE, url: "/" })).toBe(true);
    expect(isPushNavigateMessage({ type: "other", url: "/" })).toBe(false);
    expect(isPushNavigateMessage(null)).toBe(false);
  });
});

describe("urlBase64ToUint8Array", () => {
  it("decodes base64url without padding", () => {
    // "hi?" -> base64 "aGk/" -> base64url "aGk_"
    expect(Array.from(urlBase64ToUint8Array("aGk_"))).toEqual([104, 105, 63]);
    // "a" -> "YQ==" -> unpadded "YQ"
    expect(Array.from(urlBase64ToUint8Array("YQ"))).toEqual([97]);
  });
});
