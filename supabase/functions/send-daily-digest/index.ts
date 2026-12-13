// Supabase Edge Function (Deno): daily digest push (reminders phase 3).
// Called every 15 min by pg_cron (supabase/cron.sql) with an `x-cron-token`
// header checked against the Vault secret. For each user with push
// subscriptions whose local digest time is due, claims the day in
// notification_log (one per user per local day) and pushes one notification.
// Rules live in ./engine.js, generated from src/lib (npm run build:functions).
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import {
  composeUserDigest,
  digestPrefsFromRow,
  isDigestDue,
  localClock,
  pickActiveSemesterId,
} from "./engine.js";

interface SubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  timezone: string;
  updated_at: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/** Legacy service_role key, or the first secret key on projects using the new API keys. */
function resolveServiceKey(): string | null {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (!secretKeys) return null;
  try {
    const parsed: unknown = JSON.parse(secretKeys);
    const values = parsed && typeof parsed === "object" ? Object.values(parsed) : [];
    return values.find((v): v is string => typeof v === "string") ?? null;
  } catch {
    return secretKeys;
  }
}

async function loadUserRows(admin: SupabaseClient, userId: string, semesterId: string) {
  const byUser = (table: string) =>
    admin.from(table).select("*").eq("user_id", userId).eq("semester_id", semesterId);
  const [subjects, exams, topics, reviews, attendance] = await Promise.all([
    byUser("subjects"),
    byUser("exams"),
    byUser("study_topics"),
    byUser("reviews"),
    byUser("class_attendance"),
  ]);
  for (const r of [subjects, exams, topics, reviews, attendance]) {
    if (r.error) throw new Error(r.error.message);
  }
  return {
    subjects: subjects.data ?? [],
    exams: exams.data ?? [],
    topics: topics.data ?? [],
    reviews: reviews.data ?? [],
    attendance: attendance.data ?? [],
  };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const serviceKey = resolveServiceKey();
  const vapidPublic = Deno.env.get("VAPID_PUBLIC_KEY");
  const vapidPrivate = Deno.env.get("VAPID_PRIVATE_KEY");
  const vapidSubject = Deno.env.get("VAPID_SUBJECT");
  if (!serviceKey || !vapidPublic || !vapidPrivate || !vapidSubject) {
    return json({ error: "not_configured" }, 500);
  }

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Deployed with verify_jwt=false: the cron token is the auth check.
  const token = req.headers.get("x-cron-token") ?? "";
  const { data: tokenOk, error: tokenError } = await admin.rpc("verify_digest_cron_token", { token });
  if (tokenError || tokenOk !== true) return json({ error: "unauthorized" }, 401);

  webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

  const { data: subRows, error: subError } = await admin
    .from("push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth, timezone, updated_at");
  if (subError) return json({ error: "query_failed" }, 500);

  const byUser = new Map<string, SubscriptionRow[]>();
  for (const sub of (subRows ?? []) as SubscriptionRow[]) {
    const list = byUser.get(sub.user_id) ?? [];
    list.push(sub);
    byUser.set(sub.user_id, list);
  }
  const userIds = [...byUser.keys()];
  if (userIds.length === 0) return json({ users: 0, sent: 0 });

  const { data: prefRows } = await admin.from("notification_prefs").select("*").in("user_id", userIds);
  const prefsByUser = new Map((prefRows ?? []).map((r) => [r.user_id as string, r]));

  const now = Date.now();
  const summary = { users: userIds.length, due: 0, sent: 0, empty: 0, removed: 0, failed: 0 };

  for (const [userId, subs] of byUser) {
    const prefs = digestPrefsFromRow(prefsByUser.get(userId));
    if (!prefs.digestEnabled) continue;
    // Most recently refreshed device decides the user's time zone.
    const latest = subs.slice().sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0]!;
    const clock = localClock(now, latest.timezone);
    if (!isDigestDue(clock.minutes, prefs.digestTime)) continue;

    // Claim the day first so overlapping runs never double-send.
    const { data: claim, error: claimError } = await admin
      .from("notification_log")
      .insert({ user_id: userId, kind: "daily_digest", date_key: clock.dateKey })
      .select("id")
      .single();
    if (claimError || !claim) continue; // already claimed (unique violation) or transient error
    summary.due += 1;

    try {
      const { data: semesters, error: semError } = await admin
        .from("semesters")
        .select("id, is_active, is_archived, created_at")
        .eq("user_id", userId);
      if (semError) throw new Error(semError.message);
      const semesterId = pickActiveSemesterId(semesters ?? []);
      const content = semesterId
        ? composeUserDigest(await loadUserRows(admin, userId, semesterId), clock.dateKey, prefs)
        : null;

      if (!content) {
        await admin.from("notification_log").update({ status: "empty" }).eq("id", claim.id);
        summary.empty += 1;
        continue;
      }

      const payload = JSON.stringify(content);
      let delivered = 0;
      for (const sub of subs) {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            payload,
            // "high" so Android Doze does not hold it until the screen turns on; every push is user-visible.
            { TTL: 6 * 60 * 60, urgency: "high" },
          );
          delivered += 1;
          await admin.from("push_subscriptions").update({ last_success_at: new Date().toISOString() }).eq("id", sub.id);
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            await admin.from("push_subscriptions").delete().eq("id", sub.id);
            summary.removed += 1;
          } else {
            console.error("digest push failed", status ?? String(err));
          }
        }
      }
      await admin
        .from("notification_log")
        .update({ status: delivered > 0 ? "sent" : "failed", sent_count: delivered })
        .eq("id", claim.id);
      if (delivered > 0) summary.sent += 1;
      else summary.failed += 1;
    } catch (err) {
      // Release the claim so the next run (still inside the catch-up window) retries.
      await admin.from("notification_log").delete().eq("id", claim.id);
      summary.failed += 1;
      console.error("digest user failed", String(err));
    }
  }

  return json(summary);
});
