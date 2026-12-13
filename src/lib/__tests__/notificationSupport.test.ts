import { describe, expect, it, vi } from "vitest";
import {
  applyAppBadge,
  DEFAULT_REMINDER_PREFS,
  detectReminderEnvironment,
  getTestCooldownSeconds,
  LEGACY_DIGEST_DISMISS_KEY,
  readLastTestNotificationAt,
  TEST_NOTIFICATION_COOLDOWN_MS,
  writeLastTestNotificationAt,
  readDismissedDigestSignature,
  readReminderPrefs,
  REMINDER_PREFS_KEY,
  resolveReminderStatus,
  writeDismissedDigestSignature,
  writeReminderPrefs,
  type RawReminderEnvironment,
} from "../notificationSupport";

const IPHONE_17 =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1";
const IPHONE_16_3 =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 16_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.3 Mobile/15E148 Safari/604.1";
const IPAD_DESKTOP_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
const WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

function raw(overrides: Partial<RawReminderEnvironment>): RawReminderEnvironment {
  return {
    userAgent: WINDOWS,
    maxTouchPoints: 0,
    isStandalone: false,
    notificationApi: true,
    permission: "default",
    badgeApi: false,
    ...overrides,
  };
}

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => Array.from(map.keys())[i] ?? null,
    removeItem: (k) => void map.delete(k),
    setItem: (k, v) => void map.set(k, v),
  };
}

describe("detectReminderEnvironment", () => {
  it("detects iPhone with its iOS version", () => {
    const env = detectReminderEnvironment(raw({ userAgent: IPHONE_17, maxTouchPoints: 5 }));
    expect(env.platform).toBe("ios");
    expect(env.iosVersion).toEqual({ major: 17, minor: 2 });
  });

  it("detects iPadOS behind a Mac user agent through touch support", () => {
    expect(detectReminderEnvironment(raw({ userAgent: IPAD_DESKTOP_UA, maxTouchPoints: 5 })).platform).toBe("ios");
    expect(detectReminderEnvironment(raw({ userAgent: IPAD_DESKTOP_UA, maxTouchPoints: 0 })).platform).toBe(
      "desktop",
    );
  });

  it("detects Android and desktop", () => {
    expect(detectReminderEnvironment(raw({ userAgent: ANDROID })).platform).toBe("android");
    expect(detectReminderEnvironment(raw({ userAgent: WINDOWS })).platform).toBe("desktop");
  });

  it("drops the permission when the notification API is missing", () => {
    expect(detectReminderEnvironment(raw({ notificationApi: false, permission: "granted" })).permission).toBeNull();
  });
});

describe("resolveReminderStatus", () => {
  it("asks iOS users to update below 16.4", () => {
    const env = detectReminderEnvironment(raw({ userAgent: IPHONE_16_3, isStandalone: true }));
    expect(resolveReminderStatus(env)).toBe("ios-outdated");
  });

  it("asks iOS users to install the app when running in Safari", () => {
    const env = detectReminderEnvironment(raw({ userAgent: IPHONE_17, notificationApi: false, permission: null }));
    expect(resolveReminderStatus(env)).toBe("ios-install-required");
  });

  it("returns the permission once installed on iOS", () => {
    const env = detectReminderEnvironment(raw({ userAgent: IPHONE_17, isStandalone: true, permission: "granted" }));
    expect(resolveReminderStatus(env)).toBe("granted");
  });

  it("does not require installation on Android", () => {
    const env = detectReminderEnvironment(raw({ userAgent: ANDROID, permission: "denied" }));
    expect(resolveReminderStatus(env)).toBe("denied");
  });

  it("reports unsupported browsers", () => {
    const env = detectReminderEnvironment(raw({ notificationApi: false, permission: null }));
    expect(resolveReminderStatus(env)).toBe("unsupported");
  });
});

describe("applyAppBadge", () => {
  it("sets the badge for a positive count and clears it at zero", async () => {
    const nav = { setAppBadge: vi.fn().mockResolvedValue(undefined), clearAppBadge: vi.fn().mockResolvedValue(undefined) };
    await applyAppBadge(3, nav);
    expect(nav.setAppBadge).toHaveBeenCalledWith(3);
    await applyAppBadge(0, nav);
    expect(nav.clearAppBadge).toHaveBeenCalledTimes(1);
  });

  it("is a no-op without the API and swallows failures", async () => {
    await expect(applyAppBadge(2, {})).resolves.toBeUndefined();
    const nav = { setAppBadge: vi.fn().mockRejectedValue(new Error("denied")) };
    await expect(applyAppBadge(2, nav)).resolves.toBeUndefined();
  });
});

describe("reminder prefs", () => {
  it("defaults when missing or corrupted and round-trips writes", () => {
    const storage = memoryStorage();
    expect(readReminderPrefs(storage)).toEqual(DEFAULT_REMINDER_PREFS);
    storage.setItem(REMINDER_PREFS_KEY, "{not json");
    expect(readReminderPrefs(storage)).toEqual(DEFAULT_REMINDER_PREFS);
    writeReminderPrefs({ badgeEnabled: false, pushEnabled: true }, storage);
    expect(readReminderPrefs(storage)).toEqual({ badgeEnabled: false, pushEnabled: true });
  });

  it("fills fields missing from prefs saved by an older version", () => {
    const storage = memoryStorage();
    storage.setItem(REMINDER_PREFS_KEY, JSON.stringify({ badgeEnabled: false }));
    expect(readReminderPrefs(storage)).toEqual({ badgeEnabled: false, pushEnabled: false });
  });

  it("stores the dismissed digest signature", () => {
    const storage = memoryStorage();
    expect(readDismissedDigestSignature(storage)).toBeNull();
    writeDismissedDigestSignature("2026-08-17|rev:2", storage);
    expect(readDismissedDigestSignature(storage)).toBe("2026-08-17|rev:2");
  });

  it("drops the dismissal key left by older versions", () => {
    const storage = memoryStorage();
    storage.setItem(LEGACY_DIGEST_DISMISS_KEY, "2026-08-17|rev:2");
    readDismissedDigestSignature(storage);
    expect(storage.getItem(LEGACY_DIGEST_DISMISS_KEY)).toBeNull();
  });
});

describe("test notification cooldown", () => {
  it("allows a test when none was sent or the cooldown passed", () => {
    expect(getTestCooldownSeconds(null, 1_000_000)).toBe(0);
    expect(getTestCooldownSeconds(0, TEST_NOTIFICATION_COOLDOWN_MS)).toBe(0);
  });

  it("rounds the remaining time up to whole seconds", () => {
    expect(getTestCooldownSeconds(0, 1)).toBe(90);
    expect(getTestCooldownSeconds(0, TEST_NOTIFICATION_COOLDOWN_MS - 1500)).toBe(2);
  });

  it("does not lock when the clock moved backwards", () => {
    expect(getTestCooldownSeconds(10_000, 5_000)).toBe(0);
  });

  it("persists the last test time", () => {
    const storage = memoryStorage();
    expect(readLastTestNotificationAt(storage)).toBeNull();
    writeLastTestNotificationAt(123_456, storage);
    expect(readLastTestNotificationAt(storage)).toBe(123_456);
  });
});
