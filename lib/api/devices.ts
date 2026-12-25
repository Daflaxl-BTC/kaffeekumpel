/**
 * Geräte abmelden: Handy verloren, Rechner geteilt, Mitglied ausgeschieden.
 *
 * Cookies und App-Anmeldungen sind signiert und deshalb nicht einzeln
 * rückrufbar. Jede trägt aber den Stand members.session_version. Erhöhen wir
 * ihn, passt keine ältere Anmeldung mehr; der Server prüft das bei jedem
 * Zugriff (isCurrentSession).
 */

import { z } from "zod";
import { supabaseService } from "@/lib/supabase/server";
import type { SessionPayload } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { loadMemberContext, requireAdmin } from "@/lib/api/context";
import { logAudit } from "@/lib/api/audit";
import { isSchemaMissing } from "@/lib/db/errors";
import type { MemberRow } from "@/lib/api/types";

async function bumpVersion(member: MemberRow): Promise<number> {
  if (typeof member.session_version !== "number") {
    throw new ApiError(503, "feature_unavailable", "Das Abmelden ist gerade nicht verfügbar. Bitte versuch es später noch einmal.");
  }
  const sb = supabaseService();
  const next = member.session_version + 1;
  // Nur vom gelesenen Stand aus: Zwei gleichzeitige Abmeldungen ergeben einen Schritt, nicht zwei.
  const { data, error } = await sb
    .from("members")
    .update({ session_version: next })
    .eq("id", member.id)
    .eq("session_version", member.session_version)
    .select("id");
  if (error) {
    if (isSchemaMissing(error)) throw new ApiError(503, "feature_unavailable", "Das Abmelden ist gerade nicht verfügbar.");
    throw new ApiError(500, "db_error", error.message);
  }
  if (!data || data.length === 0) {
    throw new ApiError(409, "conflict", "Die Geräte wurden gerade schon abgemeldet. Bitte lade die Seite neu.");
  }
  // Noch gültige Zugangscodes würden die Abmeldung sofort wieder aufheben.
  await sb
    .from("access_codes")
    .update({ expires_at: new Date().toISOString() })
    .eq("member_id", member.id)
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString());
  return next;
}

/** Alle anderen eigenen Geräte abmelden. Gibt die neue Anmeldung für dieses Gerät zurück. */
export async function signOutOtherDevicesCore(session: SessionPayload): Promise<SessionPayload> {
  const { group, me } = await loadMemberContext(session);
  const v = await bumpVersion(me);
  await logAudit({ group_id: group.id, actor_id: me.id, target_id: me.id, action: "devices_signed_out" });
  return { group_id: group.id, slug: group.slug, member_id: me.id, name: me.name, v };
}

/** Verwaltung: ein Mitglied auf allen Geräten abmelden. Danach braucht es einen neuen Zugangscode. */
export async function signOutMemberCore(session: SessionPayload, memberId: string): Promise<{ name: string }> {
  const targetId = z.string().uuid().parse(memberId);
  const { group, me } = await loadMemberContext(session);
  requireAdmin(me);
  if (targetId === me.id) {
    throw new ApiError(422, "use_own_sign_out", "Deine eigenen Geräte meldest du unter „Mein Bereich“ ab.");
  }
  const { data, error } = await supabaseService()
    .from("members")
    .select("*")
    .eq("id", targetId)
    .eq("group_id", group.id)
    .eq("active", true)
    .maybeSingle();
  if (error) throw new ApiError(500, "db_error", error.message);
  if (!data) throw new ApiError(404, "member_not_found", "Mitglied nicht gefunden");
  const target = data as MemberRow;
  await bumpVersion(target);
  await logAudit({ group_id: group.id, actor_id: me.id, target_id: target.id, action: "devices_signed_out" });
  return { name: target.name };
}
