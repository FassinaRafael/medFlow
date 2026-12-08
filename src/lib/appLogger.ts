import { isSupabaseConfigured, supabase } from "./supabaseClient";

export type AppLogLevel = "info" | "warn" | "error";

export interface AppLogInput {
  level?: AppLogLevel;
  event: string;
  message?: string;
  metadata?: Record<string, unknown>;
}

export interface SanitizedAppLog {
  level: AppLogLevel;
  event: string;
  message: string;
  metadata: Record<string, string | number | boolean | null>;
  app_version: string;
}

const APP_VERSION = "1.0.0";
const MAX_LOGS_PER_SESSION = 25;
const DEDUPE_WINDOW_MS = 10_000;

let sessionLogsSent = 0;
let globalHandlersInstalled = false;
const recentFingerprints = new Map<string, number>();

export function sanitizeLogPayload(input: AppLogInput): SanitizedAppLog {
  const level: AppLogLevel =
    input.level === "warn" || input.level === "error" ? input.level : "info";
  const event = String(input.event || "unknown_event")
    .trim()
    .slice(0, 80);
  const message = String(input.message ?? "")
    .trim()
    .slice(0, 480);

  const metadata: Record<string, string | number | boolean | null> = {};
  if (input.metadata && typeof input.metadata === "object") {
    let keyCount = 0;
    for (const [k, v] of Object.entries(input.metadata)) {
      if (keyCount >= 16) break;
      const safeKey = String(k).trim().slice(0, 48);
      if (!safeKey) continue;
      if (v === null || typeof v === "boolean" || typeof v === "number") {
        if (typeof v === "number" && !Number.isFinite(v)) continue;
        metadata[safeKey] = v;
        keyCount += 1;
      } else if (typeof v === "string") {
        metadata[safeKey] = v.slice(0, 200);
        keyCount += 1;
      }
    }
  }

  return {
    level,
    event: event || "unknown_event",
    message,
    metadata,
    app_version: APP_VERSION,
  };
}

export async function logAppEvent(input: AppLogInput): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  if (sessionLogsSent >= MAX_LOGS_PER_SESSION) return;

  const payload = sanitizeLogPayload(input);
  const fingerprint = `${payload.level}:${payload.event}:${payload.message}`;
  const now = Date.now();
  const lastAt = recentFingerprints.get(fingerprint);
  if (lastAt !== undefined && now - lastAt < DEDUPE_WINDOW_MS) {
    return;
  }
  recentFingerprints.set(fingerprint, now);
  sessionLogsSent += 1;

  try {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user?.id ?? null;

    await supabase.from("app_logs").insert({
      user_id: userId,
      level: payload.level,
      event: payload.event,
      message: payload.message,
      metadata: payload.metadata,
      app_version: payload.app_version,
    });
  } catch {
    // Silent failure: telemetry must never interrupt app flow or surface to users
  }
}

export function installGlobalErrorLogging(): void {
  if (globalHandlersInstalled || typeof window === "undefined") return;
  globalHandlersInstalled = true;

  window.addEventListener("error", (event) => {
    void logAppEvent({
      level: "error",
      event: "window_uncaught_error",
      message: event.message || "Uncaught window error",
      metadata: {
        filename: event.filename ? event.filename.split("/").pop() ?? "" : "",
        lineno: event.lineno ?? 0,
        colno: event.colno ?? 0,
      },
    });
  });

  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    const message =
      reason instanceof Error
        ? reason.message
        : typeof reason === "string"
          ? reason
          : "Unhandled promise rejection";
    void logAppEvent({
      level: "error",
      event: "unhandled_promise_rejection",
      message,
    });
  });
}

export function resetAppLoggerForTest(): void {
  sessionLogsSent = 0;
  recentFingerprints.clear();
}
