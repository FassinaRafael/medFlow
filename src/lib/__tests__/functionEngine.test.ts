import { describe, expect, it } from "vitest";
import committed from "../../../supabase/functions/send-daily-digest/engine.js?raw";
import { buildFunctionEngine } from "../../../scripts/build-function-engine.mjs";

describe("send-daily-digest engine bundle", () => {
  it("is up to date with src/lib (run `npm run build:functions` if this fails)", async () => {
    const normalize = (s: string): string => s.replace(/\r\n/g, "\n");
    expect(normalize(committed)).toBe(normalize(await buildFunctionEngine()));
  });
});
