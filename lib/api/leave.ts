/**
 * Kasse verlassen und eigene Daten löschen (Art. 17 DSGVO).
 *
 * Name, E-Mail und PayPal-Name werden gelöscht. Die Buchungen bleiben ohne
 * Namen in der Kasse, damit die Abrechnung der anderen stimmt: Das Mitglied
 * wird zu "Ehemaliges Mitglied XXXX" und ist nicht mehr aktiv. Ein offener
 * Stand bleibt in der Abrechnung sichtbar, aber ohne Namen.
 */

import { supabaseService } from "@/lib/supabase/server";
import type { SessionPayload } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { loadMemberContext } from "@/lib/api/context";

export const FORMER_MEMBER = "Ehemaliges Mitglied";

/** Je Kasse eindeutig (members.name ist je Kasse eindeutig), ohne Bezug zur Person. */
export function formerMemberName(memberId: string): string {
  return `${FORMER_MEMBER} ${memberId.replace(/-/g, "").slice(0, 4).toUpperCase()}`;
}

export interface SuccessorCandidate {
  id: string;
  role: "admin" | "member";
  created_at: string;
}

/**
 * Wer übernimmt die Verwaltung, wenn eine Verwalterin geht? Niemand, solange
 * es noch eine andere gibt oder die Kasse leer ist; sonst das dienstälteste Mitglied.
 */
export function pickSuccessor(leavingRole: "admin" | "member", others: SuccessorCandidate[]): string | null {
  if (leavingRole !== "admin" || others.length === 0) return null;
  if (others.some((m) => m.role === "admin")) return null;
  return [...others].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))[0]!.id;
}

export async function leaveGroupCore(session: SessionPayload): Promise<{ left: true }> {
  const { group, me } = await loadMemberContext(session);
  const sb = supabaseService();

  // 1. Reservierte Aufgaben wieder freigeben.
  const { error: taskErr } = await sb
    .from("tasks")
    .update({ claimed_by_member_id: null, claimed_at: null, claimed_until: null, claimed_reward_cups: null })
    .eq("group_id", group.id)
    .eq("claimed_by_member_id", me.id);
  // Tabelle fehlt nur in sehr alten Installationen; dann gibt es auch nichts freizugeben.
  if (taskErr && taskErr.code !== "42P01" && taskErr.code !== "PGRST205") {
    throw new ApiError(500, "db_error", taskErr.message);
  }

  // 2. Verwaltung übergeben, falls sonst niemand mehr verwalten könnte.
  const { data: others, error: othersErr } = await sb
    .from("members")
    .select("id, role, created_at")
    .eq("group_id", group.id)
    .eq("active", true)
    .neq("id", me.id);
  if (othersErr) throw new ApiError(500, "db_error", othersErr.message);
  const successor = pickSuccessor(me.role, (others ?? []) as SuccessorCandidate[]);
  if (successor) {
    const { error } = await sb.from("members").update({ role: "admin" }).eq("id", successor);
    if (error) throw new ApiError(500, "db_error", error.message);
  }

  // 3. Persönliche Daten löschen und das Mitglied stilllegen.
  const { error } = await sb
    .from("members")
    .update({ name: formerMemberName(me.id), email: null, paypal_handle: null, role: "member", active: false })
    .eq("id", me.id);
  if (error) throw new ApiError(500, "db_error", error.message);

  // 4. Gespeicherte Rückblick-Texte der Kasse verwerfen: Sie können den Namen enthalten.
  //    Reiner Zwischenspeicher; schlägt das fehl, läuft er ohnehin am nächsten Tag ab.
  await sb
    .from("ai_cache")
    .delete()
    .eq("group_id", group.id)
    .like("kind", "recap:%")
    .then(
      () => undefined,
      () => undefined,
    );

  return { left: true };
}
