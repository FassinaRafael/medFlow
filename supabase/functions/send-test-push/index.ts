// Supabase Edge Function (Deno): sends a test Web Push to every device of the
// calling user. Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
// (a "mailto:" or "https:" contact; Apple rejects pushes without a valid one).
// SUPABASE_URL and SUPABASE_ANON_KEY / SUPABASE_PUBLISHABLE_KEYS are injected by the platform.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

/** Legacy anon key, or the first publishable key on projects using the new API keys. */
function resolveClientKey(): string | null {
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  if (anon) return anon;
  const publishable = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
  if (!publishable) return null;
  try {
    const parsed: unknown = JSON.parse(publishable);
    const values = parsed && typeof parsed === "object" ? Object.values(parsed) : [];
    const first = values.find((v): v is string => typeof v === "string");
    return first ?? null;
  } catch {
    return publishable;
  }
}

const TEST_PAYLOAD = JSON.stringify({
  title: "MedFlow",
  body: "Notificação de teste: os lembretes estão funcionando neste aparelho.",
  url: "/?tab=hoje",
  tag: "medflow-test",
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const vapidPublic = Deno.env.get("VAPID_PUBLIC_KEY");
  const vapidPrivate = Deno.env.get("VAPID_PRIVATE_KEY");
  const vapidSubject = Deno.env.get("VAPID_SUBJECT");
  if (!vapidPublic || !vapidPrivate || !vapidSubject) return json({ error: "push_not_configured" }, 500);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "unauthorized" }, 401);

  // User-scoped client: RLS limits every query to the caller's own rows.
  // Deployed with verify_jwt=false (new asymmetric JWT keys); getUser() below is the auth check.
  const clientKey = resolveClientKey();
  if (!clientKey) return json({ error: "client_key_missing" }, 500);
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, clientKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) return json({ error: "unauthorized" }, 401);

  const { data: subscriptions, error } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth");
  if (error) return json({ error: "query_failed" }, 500);

  webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

  let sent = 0;
  let removed = 0;
  let failed = 0;
  for (const sub of subscriptions ?? []) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        TEST_PAYLOAD,
        { TTL: 300, urgency: "high" },
      );
      sent += 1;
      await supabase
        .from("push_subscriptions")
        .update({ last_success_at: new Date().toISOString() })
        .eq("id", sub.id);
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        // Subscription expired or was revoked by the user: drop it.
        await supabase.from("push_subscriptions").delete().eq("id", sub.id);
        removed += 1;
      } else {
        failed += 1;
        console.error("push send failed", status ?? String(err));
      }
    }
  }

  return json({ sent, removed, failed });
});
