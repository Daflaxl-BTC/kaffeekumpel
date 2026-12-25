/**
 * Protokoll der Verwaltung: Wer hat wann was an der Kasse geändert?
 *
 * Alle Mitglieder können es lesen. So lässt sich etwa der Büro-Modus nicht
 * unbemerkt ausschalten. Gespeichert werden nur Kennungen, nie Namen: Wer die
 * Kasse verlässt, steht damit auch hier nur noch als „Ehemaliges Mitglied“.
 *
 * Ein Eintrag, der sich nicht schreiben lässt, hält die eigentliche Änderung
 * nicht auf (Tabelle fehlt, Datenbank kurz weg); er landet dann im Serverlog.
 */

import { supabaseService } from "@/lib/supabase/server";
import type { SessionPayload } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { loadMemberContext } from "@/lib/api/context";
import { FORMER_MEMBER } from "@/lib/api/former-member";
import { isSchemaMissing } from "@/lib/db/errors";
import { formatEuro } from "@/lib/utils";

export type AuditAction =
  | "office_mode_on"
  | "office_mode_off"
  | "joins_opened"
  | "joins_closed"
  | "open_join_on"
  | "open_join_off"
  | "price_changed"
  | "bounty_on"
  | "bounty_off"
  | "role_admin"
  | "role_member"
  | "member_added"
  | "member_removed"
  | "member_left"
  | "access_code_created"
  | "devices_signed_out"
  | "event_voided"
  | "settlement_finalized"
  | "data_exported";

/** Nur Zahlen und feste Schlüsselwörter. Bewusst kein Freitext, damit nichts Persönliches hineingerät. */
export type AuditDetails = Record<string, number | boolean>;

export interface AuditEntry {
  group_id: string;
  actor_id: string | null;
  action: AuditAction;
  target_id?: string | null;
  details?: AuditDetails;
}

/** So lange bleiben Einträge stehen. Steht auch in der Datenschutzerklärung. */
export const AUDIT_KEEP_DAYS = 365;
export const AUDIT_PAGE_SIZE = 100;

export async function logAudit(entry: AuditEntry, now: Date = new Date()): Promise<void> {
  try {
    const sb = supabaseService();
    const { error } = await sb.from("audit_log").insert({
      group_id: entry.group_id,
      actor_member_id: entry.actor_id,
      target_member_id: entry.target_id ?? null,
      action: entry.action,
      details: entry.details ?? {},
    });
    if (error) {
      if (!isSchemaMissing(error)) console.error("[audit] Eintrag nicht geschrieben:", entry.action, error.code);
      return;
    }
    // Altes gleich mit aufräumen: Ein eigener Zeitplan wäre für so wenige Zeilen zu viel.
    const cutoff = new Date(now.getTime() - AUDIT_KEEP_DAYS * 24 * 60 * 60 * 1000).toISOString();
    await sb.from("audit_log").delete().eq("group_id", entry.group_id).lt("created_at", cutoff);
  } catch (err) {
    console.error("[audit] Eintrag nicht geschrieben:", entry.action, err instanceof Error ? err.message : err);
  }
}

export interface AuditRow {
  id: string;
  actor_member_id: string | null;
  target_member_id: string | null;
  action: string;
  details: AuditDetails | null;
  created_at: string;
}

/** Ein Eintrag als fertiger deutscher Satz. Reine Funktion. Unbekanntes bleibt lesbar, statt zu brechen. */
export function auditSentence(
  row: Pick<AuditRow, "action" | "actor_member_id" | "target_member_id" | "details">,
  nameOf: (id: string | null) => string,
  currency: string,
): string {
  const actor = nameOf(row.actor_member_id);
  const target = nameOf(row.target_member_id);
  const self = row.actor_member_id !== null && row.actor_member_id === row.target_member_id;
  const d = row.details ?? {};
  const euro = (v: unknown) => (typeof v === "number" ? formatEuro(v, currency) : "?");
  switch (row.action as AuditAction) {
    case "office_mode_on":
      return `${actor} hat den Büro-Modus eingeschaltet.`;
    case "office_mode_off":
      return `${actor} hat den Büro-Modus ausgeschaltet.`;
    case "joins_opened":
      return `${actor} hat den Beitritt für alle mit dem Kürzel geöffnet.`;
    case "joins_closed":
      return `${actor} hat den Beitritt geschlossen. Neue Mitglieder legt die Verwaltung an.`;
    case "open_join_on":
      return `${actor} hat den Wiedereinstieg ohne Code erlaubt.`;
    case "open_join_off":
      return `${actor} verlangt für den Wiedereinstieg einen Code.`;
    case "price_changed":
      return `${actor} hat den Tassenpreis von ${euro(d.from_cents)} auf ${euro(d.to_cents)} geändert.`;
    case "bounty_on":
      return `${actor} hat die Putzbörse eingeschaltet.`;
    case "bounty_off":
      return `${actor} hat die Putzbörse ausgeschaltet.`;
    case "role_admin":
      return `${actor} hat ${target} zur Verwaltung ernannt.`;
    case "role_member":
      return self ? `${actor} hat die Verwaltung abgegeben.` : `${actor} hat ${target} die Verwaltung entzogen.`;
    case "member_added":
      return `${actor} hat ${target} angelegt.`;
    case "member_removed":
      return `${actor} hat ${target} aus der Kasse entfernt.`;
    case "member_left":
      return "Ein Mitglied hat die Kasse verlassen.";
    case "access_code_created":
      return `${actor} hat einen Zugangscode für ${self ? "sich selbst" : target} erzeugt.`;
    case "devices_signed_out":
      return self ? `${actor} hat die eigenen Geräte abgemeldet.` : `${actor} hat alle Geräte von ${target} abgemeldet.`;
    case "event_voided":
      return `${actor} hat eine Buchung von ${target} storniert.`;
    case "settlement_finalized":
      return `${actor} hat die Abrechnung abgeschlossen (${d.transfers === 1 ? "1 Überweisung" : `${Number(d.transfers ?? 0)} Überweisungen`}).`;
    case "data_exported":
      return `${actor} hat Tabellen der Kasse exportiert.`;
    default:
      return `${actor} hat etwas an der Kasse geändert.`;
  }
}

export interface AuditView {
  entries: { id: string; created_at: string; sentence: string }[];
  /** false, solange die Tabelle fehlt. */
  available: boolean;
}

/** GET /api/v1/groups/:slug/audit: die letzten Einträge, für alle Mitglieder. */
export async function listAuditCore(session: SessionPayload): Promise<AuditView> {
  const { group } = await loadMemberContext(session);
  const sb = supabaseService();
  const { data, error } = await sb
    .from("audit_log")
    .select("id, actor_member_id, target_member_id, action, details, created_at")
    .eq("group_id", group.id)
    .order("created_at", { ascending: false })
    .limit(AUDIT_PAGE_SIZE);
  if (error) {
    if (isSchemaMissing(error)) return { entries: [], available: false };
    throw new ApiError(500, "db_error", error.message);
  }
  const { data: members, error: mErr } = await sb.from("members").select("id, name").eq("group_id", group.id);
  if (mErr) throw new ApiError(500, "db_error", mErr.message);
  const names = new Map(((members ?? []) as { id: string; name: string }[]).map((m) => [m.id, m.name]));
  const nameOf = (id: string | null) => (id ? (names.get(id) ?? FORMER_MEMBER) : FORMER_MEMBER);
  return {
    available: true,
    entries: ((data ?? []) as AuditRow[]).map((r) => ({
      id: r.id,
      created_at: r.created_at,
      sentence: auditSentence(r, nameOf, group.currency),
    })),
  };
}
