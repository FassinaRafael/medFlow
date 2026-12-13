/**
 * Browser capabilities for reminders (notification permission, app icon badge)
 * and the device-local reminder preferences. Detection is pure over an injected
 * environment so it can be unit-tested; `readReminderEnvironment` reads globals.
 */

export type ReminderPlatform = "ios" | "android" | "desktop";

export interface ReminderEnvironment {
  platform: ReminderPlatform;
  /** iOS/iPadOS major.minor, when detectable. */
  iosVersion: { major: number; minor: number } | null;
  /** Running as an installed app (home screen / standalone window). */
  isStandalone: boolean;
  /** Notification + service worker + push APIs are all exposed. */
  notificationApi: boolean;
  permission: NotificationPermission | null;
  badgeApi: boolean;
}

export type ReminderStatus =
  | "ios-outdated"
  | "ios-install-required"
  | "unsupported"
  | "default"
  | "granted"
  | "denied";

export interface RawReminderEnvironment {
  userAgent: string;
  maxTouchPoints: number;
  isStandalone: boolean;
  notificationApi: boolean;
  permission: NotificationPermission | null;
  badgeApi: boolean;
}

/** Web Push for home-screen web apps arrived in iOS/iPadOS 16.4. */
const IOS_MIN_PUSH = { major: 16, minor: 4 } as const;

function parseIosVersion(userAgent: string): { major: number; minor: number } | null {
  const osMatch = /OS (\d+)_(\d+)/.exec(userAgent);
  const versionMatch = /Version\/(\d+)\.(\d+)/.exec(userAgent);
  const match = osMatch ?? versionMatch;
  if (!match) return null;
  return { major: Number(match[1]), minor: Number(match[2]) };
}

export function detectReminderEnvironment(raw: RawReminderEnvironment): ReminderEnvironment {
  const ua = raw.userAgent;
  // iPadOS 13+ reports a Mac user agent; touch support tells them apart.
  const isIos = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && raw.maxTouchPoints > 1);
  const platform: ReminderPlatform = isIos ? "ios" : /Android/i.test(ua) ? "android" : "desktop";
  return {
    platform,
    iosVersion: isIos ? parseIosVersion(ua) : null,
    isStandalone: raw.isStandalone,
    notificationApi: raw.notificationApi,
    permission: raw.notificationApi ? raw.permission : null,
    badgeApi: raw.badgeApi,
  };
}

export function resolveReminderStatus(env: ReminderEnvironment): ReminderStatus {
  if (env.platform === "ios") {
    const v = env.iosVersion;
    if (v && (v.major < IOS_MIN_PUSH.major || (v.major === IOS_MIN_PUSH.major && v.minor < IOS_MIN_PUSH.minor))) {
      return "ios-outdated";
    }
    if (!env.isStandalone) return "ios-install-required";
  }
  if (!env.notificationApi || env.permission === null) return "unsupported";
  return env.permission;
}

export function readReminderEnvironment(): ReminderEnvironment {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return detectReminderEnvironment({
      userAgent: "",
      maxTouchPoints: 0,
      isStandalone: false,
      notificationApi: false,
      permission: null,
      badgeApi: false,
    });
  }
  const nav = navigator as Navigator & { standalone?: boolean };
  const isStandalone =
    nav.standalone === true ||
    (typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches);
  const notificationApi =
    "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
  return detectReminderEnvironment({
    userAgent: nav.userAgent,
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    isStandalone,
    notificationApi,
    permission: notificationApi ? Notification.permission : null,
    badgeApi: "setAppBadge" in navigator,
  });
}

/** Must be called from a user gesture (iOS rejects prompts otherwise). */
export async function requestNotificationPermission(): Promise<NotificationPermission | null> {
  if (typeof window === "undefined" || !("Notification" in window)) return null;
  try {
    return await Notification.requestPermission();
  } catch {
    return null;
  }
}

interface BadgeNavigator {
  setAppBadge?: (count?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
}

/** Sets (count > 0) or clears the app icon badge. Never throws. */
export async function applyAppBadge(
  count: number,
  nav: BadgeNavigator | undefined = typeof navigator === "undefined"
    ? undefined
    : (navigator as unknown as BadgeNavigator),
): Promise<void> {
  if (!nav?.setAppBadge) return;
  try {
    if (count > 0) {
      await nav.setAppBadge(count);
    } else if (nav.clearAppBadge) {
      await nav.clearAppBadge();
    } else {
      await nav.setAppBadge(0);
    }
  } catch {
    // Badge is best-effort (e.g. permission not granted on iOS).
  }
}

// --- Device-local preferences ---

export const REMINDER_PREFS_KEY = "medflow_reminders_v1";

export interface ReminderPrefs {
  badgeEnabled: boolean;
  /** User opted in to push reminders on this device. */
  pushEnabled: boolean;
}

export const DEFAULT_REMINDER_PREFS: ReminderPrefs = { badgeEnabled: true, pushEnabled: false };

function getSafeStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function readReminderPrefs(storage: Storage | null = getSafeStorage()): ReminderPrefs {
  if (!storage) return DEFAULT_REMINDER_PREFS;
  try {
    const raw = storage.getItem(REMINDER_PREFS_KEY);
    if (!raw) return DEFAULT_REMINDER_PREFS;
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      const record = parsed as Partial<Record<keyof ReminderPrefs, unknown>>;
      return {
        badgeEnabled:
          typeof record.badgeEnabled === "boolean" ? record.badgeEnabled : DEFAULT_REMINDER_PREFS.badgeEnabled,
        pushEnabled:
          typeof record.pushEnabled === "boolean" ? record.pushEnabled : DEFAULT_REMINDER_PREFS.pushEnabled,
      };
    }
  } catch {
    // Corrupted value: fall back to defaults.
  }
  return DEFAULT_REMINDER_PREFS;
}

export function writeReminderPrefs(prefs: ReminderPrefs, storage: Storage | null = getSafeStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(REMINDER_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Storage full or blocked: preference stays in memory only.
  }
}

// --- Daily digest dismissal (Today banner) ---

export const DIGEST_DISMISS_KEY = "medflow_today_alerts_dismissed_v1";
/** Signature format used before the Today alerts dismissal; no longer read. */
export const LEGACY_DIGEST_DISMISS_KEY = "medflow_digest_dismissed_v1";

export function readDismissedDigestSignature(storage: Storage | null = getSafeStorage()): string | null {
  try {
    storage?.removeItem(LEGACY_DIGEST_DISMISS_KEY);
    return storage?.getItem(DIGEST_DISMISS_KEY) ?? null;
  } catch {
    return null;
  }
}

export function writeDismissedDigestSignature(
  signature: string,
  storage: Storage | null = getSafeStorage(),
): void {
  try {
    storage?.setItem(DIGEST_DISMISS_KEY, signature);
  } catch {
    // Ignore: the banner simply shows again.
  }
}

// --- Test notification cooldown ---

/** Repeated identical tests look like spam to Chrome's notification filter. */
export const TEST_NOTIFICATION_COOLDOWN_MS = 90_000;
export const TEST_NOTIFICATION_AT_KEY = "medflow_push_test_at_v1";

/** Whole seconds left before another test may be sent (0 = allowed). */
export function getTestCooldownSeconds(lastSentAtMs: number | null, nowMs: number): number {
  if (lastSentAtMs === null || !Number.isFinite(lastSentAtMs)) return 0;
  const elapsed = nowMs - lastSentAtMs;
  // A clock moved backwards must not lock the button forever.
  if (elapsed < 0) return 0;
  const remaining = TEST_NOTIFICATION_COOLDOWN_MS - elapsed;
  return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
}

export function readLastTestNotificationAt(storage: Storage | null = getSafeStorage()): number | null {
  try {
    const raw = storage?.getItem(TEST_NOTIFICATION_AT_KEY);
    const value = raw ? Number(raw) : NaN;
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

export function writeLastTestNotificationAt(atMs: number, storage: Storage | null = getSafeStorage()): void {
  try {
    storage?.setItem(TEST_NOTIFICATION_AT_KEY, String(atMs));
  } catch {
    // Ignore: cooldown then only lasts for this session.
  }
}
