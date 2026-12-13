import { DEFAULT_DIGEST_PREFS, type DigestPrefs } from "./digestScheduler";
import { digestPrefsFromRow, digestPrefsToRow } from "./serverDigest";
import { supabase } from "./supabaseClient";

/**
 * Daily digest preferences live only in the cloud (`notification_prefs`): the
 * server needs them to schedule pushes, and push already requires an account.
 */

export async function loadDigestPrefs(userId: string): Promise<DigestPrefs> {
  if (!supabase) return DEFAULT_DIGEST_PREFS;
  const { data, error } = await supabase
    .from("notification_prefs")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return digestPrefsFromRow(data);
}

export async function saveDigestPrefs(userId: string, prefs: DigestPrefs): Promise<void> {
  if (!supabase) throw new Error("Nuvem indisponível.");
  const { error } = await supabase
    .from("notification_prefs")
    .upsert(digestPrefsToRow(userId, prefs, new Date().toISOString()), { onConflict: "user_id" });
  if (error) throw new Error(error.message);
}

/** "05:00" … "23:00" every 30 minutes (the scheduler runs every 15). */
export const DIGEST_TIME_OPTIONS: readonly string[] = Array.from({ length: 37 }, (_, i) => {
  const minutes = 5 * 60 + i * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
});
