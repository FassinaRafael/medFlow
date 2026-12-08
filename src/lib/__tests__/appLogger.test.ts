import { describe, expect, it } from "vitest";
import { logAppEvent, resetAppLoggerForTest, sanitizeLogPayload } from "../appLogger";

describe("appLogger", () => {
  it("sanitizes event names, truncates messages, and strips non-primitive metadata", () => {
    const longEvent = "e".repeat(120);
    const longMessage = "m".repeat(700);
    const result = sanitizeLogPayload({
      level: "error",
      event: longEvent,
      message: longMessage,
      metadata: {
        mode: "ai",
        count: 3,
        ok: true,
        empty: null,
        invalidNum: Number.NaN,
        nestedObject: { pastedText: "should be stripped" },
        nestedArray: [1, 2, 3],
      },
    });

    expect(result.level).toBe("error");
    expect(result.event).toHaveLength(80);
    expect(result.message).toHaveLength(480);
    expect(result.metadata).toEqual({
      mode: "ai",
      count: 3,
      ok: true,
      empty: null,
    });
  });

  it("no-ops safely without throwing when Supabase is not configured in tests", async () => {
    resetAppLoggerForTest();
    await expect(
      logAppEvent({
        level: "info",
        event: "test_event",
        message: "safe no-op",
      }),
    ).resolves.toBeUndefined();
  });
});
