/**
 * Settlement-Kernlogik — geteilt von Web-Actions und /api/v1-Routes.
 * Nutzt die reine Rechenlogik aus lib/settlement/* (nur dünn hier exponiert).
 */

import { supabaseService } from "@/lib/supabase/server";
import { FORMER_MEMBER } from "@/lib/api/leave";
import { computeSettlement } from "@/lib/settlement/calculate";
import { buildPaypalMeLink, isValidPaypalHandle } from "@/lib/settlement/paypal";
import type { SessionPayload } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { loadEventsAfter } from "@/lib/api/events-load";
import { assertActiveMember } from "@/lib/api/context";
import type { GroupRow, MemberRow, OpenDebt, SettlementSnapshot } from "@/lib/api/types";

async function loadGroupAndPeriod(slug: string) {
  const sb = supabaseService();
  const { data: groupRaw } = await sb
    .from("groups")
    .select("id, slug, coffee_price_cents, currency, created_at")
    .eq("slug", slug)
    .single();
  if (!groupRaw) throw new ApiError(404, "group_not_found", "Gruppe nicht gefunden");
  const group = groupRaw as Pick<GroupRow, "id" | "slug" | "coffee_price_cents" | "currency" | "created_at">;

  const { data: lastSettlement } = await sb
    .from("settlements")
    .select("covered_to")
    .eq("group_id", group.id)
    .order("finalized_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const coveredFrom = lastSettlement ? new Date(lastSettlement.covered_to) : new Date(group.created_at);
  return { sb, group, coveredFrom };
}

export interface DebtRow {
  id: string;
  from_member_id: string;
  to_member_id: string;
  amount_cents: number;
  created_at: string;
}

type DebtMember = Pick<MemberRow, "id" | "name" | "paypal_handle">;

/**
 * Macht aus Datenbankzeilen die Anzeige: Namen dazu (ehemalige Mitglieder ohne
 * Namen) und der paypal.me-Link, wenn die empfangende Person einen gültigen
 * PayPal-Namen hat. Reine Funktion, damit sie ohne Datenbank testbar ist.
 */
export function presentOpenDebts(rows: DebtRow[], members: DebtMember[], currency: GroupRow["currency"]): OpenDebt[] {
  const byId = new Map(members.map((m) => [m.id, m]));
  return rows.map((d) => {
    const to = byId.get(d.to_member_id);
    const handle = to?.paypal_handle ?? null;
    const canPay = !!handle && isValidPaypalHandle(handle) && Number.isInteger(d.amount_cents) && d.amount_cents > 0;
    return {
      id: d.id,
      from_member_id: d.from_member_id,
      to_member_id: d.to_member_id,
      from_name: byId.get(d.from_member_id)?.name ?? FORMER_MEMBER,
      to_name: to?.name ?? FORMER_MEMBER,
      amount_cents: d.amount_cents,
      paypal_url: canPay ? buildPaypalMeLink({ handle: handle!, amount_cents: d.amount_cents, currency }) : null,
      created_at: d.created_at,
    };
  });
}

/**
 * Offene Überweisungen einer Kasse. Mitglieder gehören immer zu genau einer
 * Kasse, deshalb genügt der Filter über die zahlende Person.
 */
export async function loadOpenDebts(
  sb: ReturnType<typeof supabaseService>,
  members: DebtMember[],
  currency: GroupRow["currency"],
): Promise<OpenDebt[]> {
  if (members.length === 0) return [];
  const { data, error } = await sb
    .from("debts")
    .select("id, from_member_id, to_member_id, amount_cents, created_at")
    .eq("status", "open")
    .in("from_member_id", members.map((m) => m.id))
    .order("created_at", { ascending: true });
  if (error) throw new ApiError(500, "db_error", error.message);
  return presentOpenDebts((data ?? []) as DebtRow[], members, currency);
}

/** Summe dessen, was ein Mitglied aus abgeschlossenen Abrechnungen noch zu überweisen hat. */
export async function loadMyOpenDebtCents(sb: ReturnType<typeof supabaseService>, memberId: string): Promise<number> {
  const { data, error } = await sb.from("debts").select("amount_cents").eq("status", "open").eq("from_member_id", memberId);
  if (error) return 0; // Der Hinweis in der Kassenansicht ist nur ein Hinweis; die Abrechnung selbst meldet Fehler.
  return ((data ?? []) as { amount_cents: number }[]).reduce((sum, d) => sum + d.amount_cents, 0);
}

/** Lesezustand des aktuellen Abrechnungszeitraums — spiegelt settlement/page.tsx. */
export async function getSettlementSnapshot(session: SessionPayload): Promise<SettlementSnapshot> {
  const { sb, group, coveredFrom } = await loadGroupAndPeriod(session.slug);

  const [{ data: members }, loaded] = await Promise.all([
    sb.from("members").select("*").eq("group_id", group.id),
    loadEventsAfter(sb, group.id, coveredFrom.toISOString()),
  ]);

  // Ehemalige Mitglieder zählen nur noch mit, wenn bei ihnen ein Betrag offen ist.
  const allMembers = (members ?? []) as MemberRow[];
  const memberList = allMembers.filter((m) => m.active);
  const eventList = loaded.events;

  const { balances, transfers } = computeSettlement(
    eventList.map((e) => ({
      member_id: e.member_id,
      type: e.type,
      cost_cents: e.cost_cents,
      reward_cents: e.reward_cents,
    })),
    group.coffee_price_cents,
    memberList.map((m) => m.id),
  );

  const byId = new Map(allMembers.map((m) => [m.id, m]));
  const activeIds = new Set(memberList.map((m) => m.id));
  const openDebts = await loadOpenDebts(sb, allMembers, group.currency);
  const isAdmin = activeIds.has(session.member_id) && byId.get(session.member_id)?.role === "admin";

  return {
    covered_from: coveredFrom.toISOString(),
    balances: balances
      .filter((b) => activeIds.has(b.member_id) || b.balance_cents !== 0)
      .map((b) => ({ ...b, name: byId.get(b.member_id)?.name ?? FORMER_MEMBER })),
    transfers: transfers.map((t) => {
      const to = byId.get(t.to_member_id);
      const paypalReady = to?.paypal_handle;
      return {
        ...t,
        from_name: byId.get(t.from_member_id)?.name ?? FORMER_MEMBER,
        to_name: to?.name ?? FORMER_MEMBER,
        paypal_url: paypalReady
          ? buildPaypalMeLink({ handle: to!.paypal_handle!, amount_cents: t.amount_cents, currency: group.currency })
          : null,
      };
    }),
    open_debts: openDebts,
    is_admin: isAdmin,
  };
}

/** Schließt den aktuellen Zeitraum ab (nur Admin). */
export async function finalizeSettlementCore(session: SessionPayload): Promise<{ settlement_id: string; transfers: number }> {
  const { sb, group, coveredFrom } = await loadGroupAndPeriod(session.slug);

  const { data: me } = await sb.from("members").select("role").eq("id", session.member_id).single();
  if (me?.role !== "admin") throw new ApiError(403, "forbidden", "Nur Admins dürfen abrechnen");

  const coveredTo = new Date();

  const [{ data: members }, loaded] = await Promise.all([
    sb.from("members").select("id").eq("group_id", group.id),
    loadEventsAfter(sb, group.id, coveredFrom.toISOString(), coveredTo.toISOString()),
  ]);
  if (loaded.truncated) {
    // Lieber gar nicht abrechnen als mit abgeschnittenen Daten falsche Schulden erzeugen.
    throw new ApiError(500, "too_many_events", "Zu viele Buchungen für eine Abrechnung. Bitte melde dich beim Support.");
  }

  const memberIds = ((members ?? []) as { id: string }[]).map((m) => m.id);
  const eventList = loaded.events.map((e) => ({
    member_id: e.member_id,
    type: e.type,
    cost_cents: e.cost_cents,
    reward_cents: e.reward_cents,
  }));

  const { transfers } = computeSettlement(eventList, group.coffee_price_cents, memberIds);
  if (transfers.length === 0) {
    // Ohne Überweisung würde der Abschluss nur alle Stände auf null setzen. Hat niemand
    // einen Einkauf eingetragen, gäbe es keine Person, an die gezahlt wird, und die
    // offenen Kaffees wären stillschweigend gestrichen.
    throw new ApiError(
      409,
      "nothing_to_settle",
      "Es gibt nichts abzurechnen. Tragt zuerst die Einkäufe ein, damit klar ist, an wen gezahlt wird.",
    );
  }

  const { data: settlement, error: sErr } = await sb
    .from("settlements")
    .insert({
      group_id: group.id,
      finalized_by_id: session.member_id,
      covered_from: coveredFrom.toISOString(),
      covered_to: coveredTo.toISOString(),
    })
    .select("id")
    .single();
  if (sErr || !settlement) throw new ApiError(500, "settlement_failed", sErr?.message ?? "Settlement fehlgeschlagen");

  if (transfers.length > 0) {
    const { error: dErr } = await sb.from("debts").insert(
      transfers.map((t) => ({
        settlement_id: settlement.id,
        from_member_id: t.from_member_id,
        to_member_id: t.to_member_id,
        amount_cents: t.amount_cents,
      })),
    );
    if (dErr) throw new ApiError(500, "db_error", dErr.message);
  }

  return { settlement_id: settlement.id, transfers: transfers.length };
}

/** Markiert eine Schuld als bezahlt — nur der Schuldner selbst. */
/**
 * Markiert eine offene Überweisung als bezahlt. Das dürfen die zahlende und die
 * empfangende Person: Wer überwiesen hat, hakt ab; wer das Geld bekommen hat, auch.
 */
export async function markDebtPaidCore(session: SessionPayload, debtId: string): Promise<void> {
  await assertActiveMember(session);
  const sb = supabaseService();
  const { data, error } = await sb
    .from("debts")
    .update({ status: "paid", paid_at: new Date().toISOString() })
    .eq("id", debtId)
    .eq("status", "open")
    .or(`from_member_id.eq.${session.member_id},to_member_id.eq.${session.member_id}`)
    .select("id");
  if (error) throw new ApiError(500, "db_error", error.message);
  if (!data || data.length === 0) {
    throw new ApiError(404, "debt_not_found", "Diese Überweisung ist schon erledigt oder gehört nicht zu dir.");
  }
}
