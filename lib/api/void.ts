/**
 * Buchungen stornieren und Mitglieder entfernen, ohne Daten zu löschen.
 *
 * Storno: Die Buchung wird als storniert markiert (wann, von wem) und zählt
 * danach weder im Stand noch in der Abrechnung oder im Rückblick. Die Zeile
 * bleibt erhalten: Der Verlauf bleibt nachvollziehbar, der Jahresrückblick
 * beruht auf vollständigen Daten. Stornieren darf, wer gebucht hat, und die
 * Verwaltung; nur im laufenden, noch nicht abgerechneten Zeitraum.
 *
 * Entfernen: Die Verwaltung legt ein Mitglied still. E-Mail und PayPal-Name
 * werden gelöscht (keine Codes mehr, keine Überweisungen an diese Person), der
 * Name bleibt bei den Buchungen, damit Abrechnung und Rückblick lesbar bleiben.
 * Wer selbst gehen will, nutzt „Kasse verlassen“ (lib/api/leave.ts).
 */

import { z } from "zod";
import { supabaseService } from "@/lib/supabase/server";
import type { SessionPayload } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { loadMemberContext, requireAdmin } from "@/lib/api/context";
import { logAudit } from "@/lib/api/audit";
import { isSchemaMissing } from "@/lib/db/errors";
import { decideVoid, type VoidCandidate } from "@/lib/void-rules";

const NOT_READY = "Das Stornieren ist gleich verfügbar. Bitte versuch es später noch einmal.";

/** Beginn des laufenden Zeitraums: Ende der letzten Abrechnung, sonst Gründung der Kasse. */
export async function periodStart(groupId: string, groupCreatedAt: string): Promise<Date> {
  const { data } = await supabaseService()
    .from("settlements")
    .select("covered_to")
    .eq("group_id", groupId)
    .order("covered_to", { ascending: false })
    .limit(1)
    .maybeSingle();
  const coveredTo = (data as { covered_to?: string } | null)?.covered_to;
  return new Date(coveredTo ?? groupCreatedAt);
}

/** POST /api/v1/groups/:slug/events/:id/void */
export async function voidEventCore(session: SessionPayload, eventId: string, now: Date = new Date()): Promise<{ voided: true }> {
  const id = z.string().uuid().parse(eventId);
  const { group, me } = await loadMemberContext(session);
  const sb = supabaseService();

  // "*": voided_at gibt es erst nach 20261220100000_event_void.sql.
  const { data: raw, error } = await sb.from("events").select("*").eq("id", id).eq("group_id", group.id).maybeSingle();
  if (error) throw new ApiError(500, "db_error", error.message);
  if (!raw) throw new ApiError(404, "event_not_found", "Buchung nicht gefunden");
  const row = raw as Record<string, unknown>;
  if (!("voided_at" in row)) throw new ApiError(503, "feature_unavailable", NOT_READY);

  const candidate: VoidCandidate = {
    member_id: String(row.member_id),
    created_at: String(row.created_at),
    task_id: typeof row.task_id === "string" ? row.task_id : null,
    voided_at: typeof row.voided_at === "string" ? row.voided_at : null,
  };
  const decision = decideVoid(candidate, { id: me.id, role: me.role }, await periodStart(group.id, group.created_at));
  if (!decision.allowed) throw new ApiError(decision.status, decision.code, decision.message);

  // Nur, wenn noch nicht storniert: Zwei gleichzeitige Stornos ändern die Zeile einmal.
  const { data: updated, error: upErr } = await sb
    .from("events")
    .update({ voided_at: now.toISOString(), voided_by: me.id })
    .eq("id", id)
    .eq("group_id", group.id)
    .is("voided_at", null)
    .select("id");
  if (upErr) {
    if (isSchemaMissing(upErr)) throw new ApiError(503, "feature_unavailable", NOT_READY);
    throw new ApiError(500, "db_error", upErr.message);
  }
  if (!updated || updated.length === 0) {
    throw new ApiError(409, "already_voided", "Diese Buchung ist schon storniert.");
  }

  // Wurde der Zeitraum genau jetzt abgerechnet, gehört die Buchung zur Abrechnung: Storno zurücknehmen.
  if (Date.parse(candidate.created_at) <= (await periodStart(group.id, group.created_at)).getTime()) {
    await sb.from("events").update({ voided_at: null, voided_by: null }).eq("id", id);
    throw new ApiError(
      409,
      "already_settled",
      "Diese Buchung ist gerade abgerechnet worden und lässt sich nicht mehr stornieren.",
    );
  }
  // Nur fremde Stornos: Wer sich selbst vertippt, muss sich dafür nicht im Protokoll wiederfinden.
  if (candidate.member_id !== me.id) {
    await logAudit({ group_id: group.id, actor_id: me.id, target_id: candidate.member_id, action: "event_voided" });
  }
  return { voided: true };
}

/** DELETE /api/v1/groups/:slug/members/:id (nur Verwaltung, nicht für sich selbst). */
export async function removeMemberCore(session: SessionPayload, memberId: string): Promise<{ removed: true; name: string }> {
  const targetId = z.string().uuid().parse(memberId);
  const { group, me } = await loadMemberContext(session);
  requireAdmin(me);
  if (targetId === me.id) {
    throw new ApiError(
      422,
      "cannot_remove_self",
      "Dich selbst entfernst du über „Mein Bereich“ und „Kasse verlassen“.",
    );
  }

  const sb = supabaseService();
  const { data: target } = await sb
    .from("members")
    .select("id, name")
    .eq("id", targetId)
    .eq("group_id", group.id)
    .eq("active", true)
    .maybeSingle();
  if (!target) throw new ApiError(404, "member_not_found", "Mitglied nicht gefunden");

  // Reservierte Aufgaben wieder freigeben. Fehlt die Tabelle, gibt es nichts freizugeben.
  const { error: taskErr } = await sb
    .from("tasks")
    .update({ claimed_by_member_id: null, claimed_at: null, claimed_until: null, claimed_reward_cups: null })
    .eq("group_id", group.id)
    .eq("claimed_by_member_id", targetId);
  if (taskErr && !isSchemaMissing(taskErr)) throw new ApiError(500, "db_error", taskErr.message);

  const { error } = await sb
    .from("members")
    .update({ active: false, email: null, paypal_handle: null, role: "member" })
    .eq("id", targetId)
    .eq("group_id", group.id);
  if (error) throw new ApiError(500, "db_error", error.message);

  await logAudit({ group_id: group.id, actor_id: me.id, target_id: targetId, action: "member_removed" });

  return { removed: true, name: (target as { name: string }).name };
}
