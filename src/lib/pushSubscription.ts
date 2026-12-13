import { logAppEvent } from "./appLogger";
import type { ReminderPlatform } from "./notificationSupport";
import { urlBase64ToUint8Array } from "./pushPayload";
import { supabase } from "./supabaseClient";

/**
 * Web Push subscription of this device. Subscriptions are per device, not part
 * of the user's synced snapshot, so they bypass the repository/outbox and talk
 * to `push_subscriptions` directly (requires being online and signed in).
 */

const vapidPublicKey = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim() ?? "";

export const isPushConfigured = Boolean(supabase) && vapidPublicKey.length > 0;

export interface PushSubscriptionRow {
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  platform: ReminderPlatform;
  timezone: string;
  updated_at: string;
}

/** Maps a browser subscription to a table row; null when keys are missing. */
export function subscriptionToRow(
  json: PushSubscriptionJSON,
  userId: string,
  platform: ReminderPlatform,
  timezone: string,
  nowIso: string,
): PushSubscriptionRow | null {
  const endpoint = json.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!endpoint || !p256dh || !auth) return null;
  return {
    user_id: userId,
    endpoint,
    p256dh,
    auth,
    platform,
    timezone: timezone || "America/Sao_Paulo",
    updated_at: nowIso,
  };
}

function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  } catch {
    return "";
  }
}

async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  return navigator.serviceWorker.ready;
}

async function saveSubscription(
  subscription: PushSubscription,
  userId: string,
  platform: ReminderPlatform,
): Promise<void> {
  if (!supabase) throw new Error("Nuvem indisponível.");
  const row = subscriptionToRow(subscription.toJSON(), userId, platform, deviceTimezone(), new Date().toISOString());
  if (!row) throw new Error("O navegador não retornou as chaves da inscrição.");
  const { error } = await supabase.from("push_subscriptions").upsert(row, { onConflict: "endpoint" });
  if (error) throw new Error(error.message);
}

/** Subscribes this device (reusing an existing subscription) and stores it. */
export async function enablePushOnDevice(userId: string, platform: ReminderPlatform): Promise<void> {
  if (!isPushConfigured) throw new Error("Notificações push não estão configuradas.");
  const registration = await getRegistration();
  if (!registration) throw new Error("Service worker indisponível neste navegador.");
  const existing = await registration.pushManager.getSubscription();
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
    }));
  await saveSubscription(subscription, userId, platform);
}

/** Removes this device's row (while still signed in) and unsubscribes. Never throws. */
export async function disablePushOnDevice(): Promise<void> {
  try {
    const registration = await getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;
    if (supabase) {
      await supabase.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
    }
    await subscription.unsubscribe();
  } catch (err) {
    void logAppEvent({
      level: "warn",
      event: "push_disable_failed",
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

/**
 * Called on app start: re-saves the subscription (endpoints can rotate) or
 * re-subscribes when the browser dropped it (common on iOS). Never throws.
 */
export async function refreshPushSubscription(userId: string, platform: ReminderPlatform): Promise<void> {
  if (!isPushConfigured || typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    await enablePushOnDevice(userId, platform);
  } catch (err) {
    void logAppEvent({
      level: "warn",
      event: "push_refresh_failed",
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

export interface TestPushResult {
  sent: number;
  removed: number;
  failed: number;
}

/** Asks the `send-test-push` Edge Function to push to all of the user's devices. */
export async function sendTestPush(): Promise<TestPushResult> {
  if (!supabase) throw new Error("Nuvem indisponível.");
  const { data, error } = await supabase.functions.invoke<TestPushResult>("send-test-push", { body: {} });
  if (error) throw new Error("Não foi possível enviar o teste. Tente novamente em instantes.");
  return data ?? { sent: 0, removed: 0, failed: 0 };
}

/** Shows a notification straight from the service worker (no server involved). */
export async function showLocalTestNotification(): Promise<void> {
  const registration = await getRegistration();
  if (!registration) throw new Error("Service worker indisponível neste navegador.");
  await registration.showNotification("MedFlow", {
    body: "Notificação de teste: este aparelho consegue exibir lembretes.",
    tag: "medflow-test",
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    data: { url: "/" },
  });
}
