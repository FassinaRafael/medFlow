import { describe, expect, it } from "vitest";
import { subscriptionToRow } from "../pushSubscription";

const NOW = "2026-12-13T10:00:00.000Z";

describe("subscriptionToRow", () => {
  it("maps endpoint and keys to a row for the user", () => {
    expect(
      subscriptionToRow(
        { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "P", auth: "A" } },
        "user-1",
        "android",
        "America/Manaus",
        NOW,
      ),
    ).toEqual({
      user_id: "user-1",
      endpoint: "https://fcm.googleapis.com/fcm/send/abc",
      p256dh: "P",
      auth: "A",
      platform: "android",
      timezone: "America/Manaus",
      updated_at: NOW,
    });
  });

  it("defaults the timezone when the device does not report one", () => {
    const row = subscriptionToRow({ endpoint: "https://e", keys: { p256dh: "P", auth: "A" } }, "u", "ios", "", NOW);
    expect(row?.timezone).toBe("America/Sao_Paulo");
  });

  it("rejects subscriptions without endpoint or keys", () => {
    expect(subscriptionToRow({ keys: { p256dh: "P", auth: "A" } }, "u", "ios", "", NOW)).toBeNull();
    expect(subscriptionToRow({ endpoint: "https://e", keys: { p256dh: "P" } }, "u", "ios", "", NOW)).toBeNull();
    expect(subscriptionToRow({ endpoint: "https://e" }, "u", "ios", "", NOW)).toBeNull();
  });
});
