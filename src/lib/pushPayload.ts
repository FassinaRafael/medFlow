import type { AppTab } from "../types/domain";

/**
 * Push message contract shared by the service worker (display + click) and
 * the server that sends pushes. Kept free of DOM/worker globals so both the
 * app, the worker bundle and tests can import it.
 */

export interface PushNotificationContent {
  title: string;
  body: string;
  /** Same-origin path opened on click, e.g. "/?tab=estudos". */
  url: string;
  /** Notifications with the same tag replace each other instead of stacking. */
  tag: string;
}

export const DEFAULT_PUSH_CONTENT: PushNotificationContent = {
  title: "MedFlow",
  body: "Você tem novidades no MedFlow.",
  url: "/",
  tag: "medflow",
};

const MAX_TITLE = 80;
const MAX_BODY = 240;

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

/** Only same-origin relative paths are allowed (no open redirects). */
export function sanitizePushUrl(value: unknown): string {
  if (typeof value !== "string") return "/";
  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) return "/";
  return trimmed;
}

/**
 * Parses a push payload. Always returns displayable content: iOS revokes the
 * subscription of workers that receive a push without showing a notification.
 */
export function parsePushPayload(text: string | null | undefined): PushNotificationContent {
  if (!text) return DEFAULT_PUSH_CONTENT;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    const body = cleanText(text, MAX_BODY);
    return body ? { ...DEFAULT_PUSH_CONTENT, body } : DEFAULT_PUSH_CONTENT;
  }
  if (!data || typeof data !== "object") return DEFAULT_PUSH_CONTENT;
  const record = data as Record<string, unknown>;
  return {
    title: cleanText(record.title, MAX_TITLE) ?? DEFAULT_PUSH_CONTENT.title,
    body: cleanText(record.body, MAX_BODY) ?? DEFAULT_PUSH_CONTENT.body,
    url: sanitizePushUrl(record.url),
    tag: cleanText(record.tag, 64) ?? DEFAULT_PUSH_CONTENT.tag,
  };
}

const APP_TABS: ReadonlySet<AppTab> = new Set<AppTab>(["hoje", "grade", "estudos", "pratica"]);

/** Reads the `tab` query param of an app URL ("/?tab=estudos" → "estudos"). */
export function resolveTabFromUrl(url: string): AppTab | null {
  try {
    const tab = new URL(url, "https://medflow.local").searchParams.get("tab");
    return tab && APP_TABS.has(tab as AppTab) ? (tab as AppTab) : null;
  } catch {
    return null;
  }
}

/** Message posted by the worker to an open window when a notification is clicked. */
export const PUSH_NAVIGATE_MESSAGE = "medflow:navigate";

export interface PushNavigateMessage {
  type: typeof PUSH_NAVIGATE_MESSAGE;
  url: string;
}

export function isPushNavigateMessage(data: unknown): data is PushNavigateMessage {
  return (
    !!data &&
    typeof data === "object" &&
    (data as PushNavigateMessage).type === PUSH_NAVIGATE_MESSAGE &&
    typeof (data as PushNavigateMessage).url === "string"
  );
}

/** Converts a base64url VAPID public key into the bytes `pushManager.subscribe` expects. */
export function urlBase64ToUint8Array(base64Url: string): Uint8Array {
  const padding = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
