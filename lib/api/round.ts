/**
 * "Kaffeerunde ausrufen" (SPEC 2.3): Event vom Typ `round`, kostenneutral.
 * Höchstens eine Runde je Person je 30 Minuten.
 */

import { supabaseService } from "@/lib/supabase/server";
import type { SessionPayload } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { loadMe } from "@/lib/api/context";
import { isEnumValueMissing } from "@/lib/db/errors";
import { roundCooldownSeconds } from "@/lib/live";

function unavailable(): ApiError {
  return new ApiError(503, "feature_unavailable", "Die Kaffeerunde ist gerade nicht verfügbar.");
}

export async function callRoundCore(session: SessionPayload, now: Date = new Date()): Promise<{ ok: true }> {
  const me = await loadMe(session);
  const sb = supabaseService();

  const { data: last, error: lastErr } = await sb
    .from("events")
    .select("created_at")
    .eq("group_id", session.group_id)
    .eq("member_id", me.id)
    .eq("type", "round")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (lastErr) {
    if (isEnumValueMissing(lastErr)) throw unavailable();
    throw new ApiError(500, "db_error", lastErr.message);
  }

  const wait = roundCooldownSeconds((last?.created_at as string | undefined) ?? null, now);
  if (wait > 0) {
    const minutes = Math.ceil(wait / 60);
    throw new ApiError(
      429,
      "round_cooldown",
      `Du hast gerade erst zur Runde gerufen. In ${minutes} ${minutes === 1 ? "Minute" : "Minuten"} geht es wieder.`,
      { retry_after_seconds: wait },
    );
  }

  const { error } = await sb.from("events").insert({
    group_id: session.group_id,
    member_id: me.id,
    type: "round",
  });
  if (error) {
    if (isEnumValueMissing(error)) throw unavailable();
    throw new ApiError(500, "db_error", error.message);
  }
  return { ok: true };
}
