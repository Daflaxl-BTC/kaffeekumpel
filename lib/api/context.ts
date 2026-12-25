/**
 * Gemeinsamer Kontext für Kern-Operationen: Kasse und eigenes Mitglied laden,
 * Admin-Prüfung, `group`-Block für API-Antworten.
 */

import { supabaseService } from "@/lib/supabase/server";
import type { SessionPayload } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import type { GroupBlock, GroupRow, MemberRow } from "@/lib/api/types";

export async function loadGroup(slug: string): Promise<GroupRow> {
  const sb = supabaseService();
  const { data } = await sb.from("groups").select("*").eq("slug", slug).maybeSingle();
  if (!data) throw new ApiError(404, "group_not_found", "Gruppe nicht gefunden");
  return data as GroupRow;
}

/** Das Mitglied hinter der Session. Fehlt es oder hat es die Kasse verlassen, gilt die Session als ungültig. */
export async function loadMe(session: SessionPayload): Promise<MemberRow> {
  const sb = supabaseService();
  const { data } = await sb
    .from("members")
    .select("*")
    .eq("id", session.member_id)
    .eq("group_id", session.group_id)
    .eq("active", true)
    .maybeSingle();
  if (!data) throw new ApiError(401, "unauthenticated", NOT_A_MEMBER);
  if (!isCurrentSession(session, data as MemberRow)) throw new ApiError(401, "unauthenticated", SIGNED_OUT);
  return data as MemberRow;
}

export const SIGNED_OUT = "Dieses Gerät wurde abgemeldet. Bitte melde dich neu an.";

/** Trägt die Anmeldung den aktuellen Stand? Nach „Geräte abmelden“ nicht mehr. */
export function isCurrentSession(session: Pick<SessionPayload, "v">, member: { session_version?: number | null }): boolean {
  return (session.v ?? 0) === (member.session_version ?? 0);
}

export const NOT_A_MEMBER = "Du bist kein Mitglied dieser Kasse mehr. Bitte neu beitreten.";

/**
 * Für Schreibwege, die sonst nur der Session vertrauen: Wer die Kasse verlassen
 * hat, darf mit einem alten Cookie oder Token nichts mehr buchen.
 */
export async function assertActiveMember(session: SessionPayload): Promise<void> {
  await loadMe(session);
}

export interface MemberContext {
  group: GroupRow;
  me: MemberRow;
}

export async function loadMemberContext(session: SessionPayload): Promise<MemberContext> {
  const [group, me] = await Promise.all([loadGroup(session.slug), loadMe(session)]);
  if (group.id !== session.group_id) throw new ApiError(401, "unauthenticated", "Session passt nicht zur Kasse");
  return { group, me };
}

export function requireAdmin(me: Pick<MemberRow, "role">): void {
  if (me.role !== "admin") {
    throw new ApiError(403, "forbidden", "Das dürfen nur Admins der Kasse.");
  }
}

function intOrNull(v: number | null | undefined): number | null {
  return typeof v === "number" && Number.isInteger(v) ? v : null;
}

export function toGroupBlock(group: GroupRow): GroupBlock {
  return {
    slug: group.slug,
    name: group.name,
    coffee_price_cents: group.coffee_price_cents,
    currency: group.currency,
    cleaning_interval_days: group.cleaning_interval_days,
    bounty_enabled: group.bounty_enabled === true,
    machine_model: typeof group.machine_model === "string" && group.machine_model ? group.machine_model : null,
    machine_price_cents: intOrNull(group.machine_price_cents),
    machine_lifetime_cups: intOrNull(group.machine_lifetime_cups),
    beans_price_cents_per_kg: intOrNull(group.beans_price_cents_per_kg),
    grams_per_cup: intOrNull(group.grams_per_cup),
    extras_cents_per_cup: intOrNull(group.extras_cents_per_cup),
    // Fehlt die Spalte noch, gilt das alte, offene Verhalten.
    open_join: group.open_join !== false,
    office_mode: group.office_mode === true,
    joins_open: group.joins_open !== false,
    created_at: new Date(group.created_at).toISOString(),
  };
}
