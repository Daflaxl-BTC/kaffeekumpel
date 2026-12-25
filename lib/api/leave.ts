/**
 * Kasse verlassen und eigene Daten löschen (Art. 17 DSGVO).
 *
 * Name, E-Mail und PayPal-Name werden gelöscht. Die Buchungen bleiben ohne
 * Namen in der Kasse, damit die Abrechnung der anderen stimmt: Das Mitglied
 * wird zu "Ehemaliges Mitglied XXXX" und ist nicht mehr aktiv.
 *
 * Voraussetzung: keine offenen Posten (siehe leaveBlockers). Solange jemand
 * der Kasse oder anderen etwas schuldet, bleiben die Daten zur Abwicklung
 * erforderlich; der Austritt ist erst danach möglich.
 */

import { supabaseService } from "@/lib/supabase/server";
import type { SessionPayload } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { loadMemberContext } from "@/lib/api/context";
import { logAudit } from "@/lib/api/audit";
import { FORMER_MEMBER } from "@/lib/api/former-member";
import { loadCurrentPeriod } from "@/lib/api/settlement";
import { formatEuro } from "@/lib/utils";

export { FORMER_MEMBER };

// ---------------------------------------------------------------------------
// Erst zahlen, dann gehen
// ---------------------------------------------------------------------------

export interface LeaveFacts {
  /** Andere aktive Mitglieder. Wer allein ist, schuldet niemandem etwas. */
  othersActive: number;
  /** Offene Überweisungen aus abgeschlossenen Abrechnungen, die ich noch zahlen muss. */
  openDebtCents: number;
  /** Mein Stand im laufenden Zeitraum (negativ = ich schulde). */
  balanceCents: number;
  /** Kassengeld, das ich verwahre. */
  kasseHeldCents: number;
  currency: string;
}

/**
 * Was einem Austritt im Weg steht, als fertige Sätze. Leere Liste = Austritt erlaubt.
 *
 * Regel: Niemand verlässt die Kasse mit offenen Posten. Wer schuldet, zahlt
 * zuerst; wer die Kasse verwahrt, übergibt sie zuerst. Ein Guthaben hindert
 * nicht: Darauf kann man verzichten.
 */
export function leaveBlockers(f: LeaveFacts): string[] {
  if (f.othersActive <= 0) return [];
  const out: string[] = [];
  if (f.openDebtCents > 0) {
    out.push(
      `Du hast noch ${formatEuro(f.openDebtCents, f.currency)} aus einer Abrechnung offen. Bitte zahle zuerst und hake die Überweisung ab.`,
    );
  }
  if (f.balanceCents < 0) {
    out.push(
      `Im laufenden Zeitraum hast du noch ${formatEuro(-f.balanceCents, f.currency)} offen. Bitte lass die Abrechnung abschließen und zahle dann.`,
    );
  }
  if (f.kasseHeldCents > 0) {
    out.push(
      `Du verwahrst ${formatEuro(f.kasseHeldCents, f.currency)} aus der Kasse. Bitte übergib sie zuerst: In der Abrechnung lässt sich wählen, wer sie künftig verwahrt.`,
    );
  }
  return out;
}

/** Lädt, was für die Austrittsprüfung zählt. Fehler brechen ab: Im Zweifel kein Austritt. */
export async function loadLeaveFacts(session: SessionPayload): Promise<LeaveFacts> {
  const period = await loadCurrentPeriod(session.slug);
  const { data, error } = await period.sb
    .from("debts")
    .select("amount_cents")
    .eq("status", "open")
    .eq("from_member_id", session.member_id);
  if (error) throw new ApiError(500, "db_error", error.message);
  const openDebtCents = ((data ?? []) as { amount_cents: number }[]).reduce((sum, d) => sum + d.amount_cents, 0);

  return {
    othersActive: period.memberList.filter((m) => m.id !== session.member_id).length,
    openDebtCents,
    balanceCents: period.result.balances.find((b) => b.member_id === session.member_id)?.balance_cents ?? 0,
    kasseHeldCents: period.result.kasse_held.find((h) => h.member_id === session.member_id)?.cents ?? 0,
    currency: period.group.currency,
  };
}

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

  // 0. Erst zahlen, dann gehen.
  const blockers = leaveBlockers(await loadLeaveFacts(session));
  if (blockers.length > 0) throw new ApiError(409, "open_obligations", blockers.join(" "));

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

  // Ohne Bezug zur Person: Der Name ist gerade gelöscht worden.
  await logAudit({ group_id: group.id, actor_id: null, action: "member_left" });

  return { left: true };
}
