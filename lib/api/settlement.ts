/**
 * Settlement-Kernlogik — geteilt von Web-Actions und /api/v1-Routes.
 * Nutzt die reine Rechenlogik aus lib/settlement/* (nur dünn hier exponiert).
 */

import { supabaseService } from "@/lib/supabase/server";
import { FORMER_MEMBER } from "@/lib/api/former-member";
import {
  parseCarry,
  settleWithKasse,
  type CarryEntry,
  type KasseSettlement,
} from "@/lib/settlement/calculate";
import { buildPaypalMeLink, isValidPaypalHandle } from "@/lib/settlement/paypal";
import type { SessionPayload } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { loadEventsAfter } from "@/lib/api/events-load";
import { assertActiveMember } from "@/lib/api/context";
import { logAudit } from "@/lib/api/audit";
import { officeSettlement } from "@/lib/office-mode";
import type { GroupRow, MemberRow, OpenDebt, SettlementSnapshot } from "@/lib/api/types";

export interface CurrentPeriod {
  sb: ReturnType<typeof supabaseService>;
  group: GroupRow;
  coveredFrom: Date;
  /** Alle Mitglieder, auch ehemalige (für Namen und offene Beträge). */
  allMembers: MemberRow[];
  /** Aktive Mitglieder. */
  memberList: MemberRow[];
  /** Stände, Überweisungen, Kassenbestand und Übertrag. */
  result: KasseSettlement;
  /** true, wenn nicht alle Buchungen des Zeitraums geladen werden konnten. */
  truncated: boolean;
}

/**
 * Wer verwahrt die Kasse? Wer schon Kassengeld hält und noch dabei ist, behält
 * es. Sonst die dienstälteste Verwalterin. Gibt es niemanden, entscheidet die Rechnung.
 */
export function pickKasseHolder(
  carry: CarryEntry[],
  activeMembers: Pick<MemberRow, "id" | "role" | "created_at">[],
): string | null {
  const active = new Map(activeMembers.map((m) => [m.id, m]));
  let current: string | null = null;
  let most = 0;
  for (const c of carry) {
    if (c.kind === "kasse" && active.has(c.member_id) && -c.cents > most) {
      most = -c.cents;
      current = c.member_id;
    }
  }
  if (current) return current;
  const admins = activeMembers
    .filter((m) => m.role === "admin")
    .sort((x, y) => Date.parse(x.created_at) - Date.parse(y.created_at) || x.id.localeCompare(y.id));
  return admins[0]?.id ?? null;
}

/**
 * Der laufende Abrechnungszeitraum einer Kasse: eine Rechnung für Ansicht,
 * Schnittstelle und Abschluss, damit alle drei dieselben Überweisungen zeigen.
 * `until` begrenzt die Buchungen nach oben (für den Abschluss).
 * `holderOverride` legt fest, wer die Kasse künftig verwahrt (Übergabe). Gilt nur
 * für aktive Mitglieder; alles andere wird ignoriert.
 */
export async function loadCurrentPeriod(slug: string, until?: Date, holderOverride?: string | null): Promise<CurrentPeriod> {
  const sb = supabaseService();
  const { data: groupRaw } = await sb.from("groups").select("*").eq("slug", slug).maybeSingle();
  if (!groupRaw) throw new ApiError(404, "group_not_found", "Gruppe nicht gefunden");
  const group = groupRaw as GroupRow;

  // "*" statt Spaltenliste: carry gibt es erst nach 20261213100400_settlement_carry.sql.
  const { data: lastSettlement } = await sb
    .from("settlements")
    .select("*")
    .eq("group_id", group.id)
    .order("finalized_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const last = lastSettlement as { covered_to: string; carry?: unknown } | null;
  const coveredFrom = last ? new Date(last.covered_to) : new Date(group.created_at);
  const carry = parseCarry(last?.carry);

  const [{ data: members }, loaded] = await Promise.all([
    sb.from("members").select("*").eq("group_id", group.id).order("created_at", { ascending: true }),
    until
      ? loadEventsAfter(sb, group.id, coveredFrom.toISOString(), until.toISOString())
      : loadEventsAfter(sb, group.id, coveredFrom.toISOString()),
  ]);

  const allMembers = (members ?? []) as MemberRow[];
  const memberList = allMembers.filter((m) => m.active);

  const result = settleWithKasse(
    loaded.events.map((e) => ({
      member_id: e.member_id,
      type: e.type,
      cost_cents: e.cost_cents,
      reward_cents: e.reward_cents,
    })),
    group.coffee_price_cents,
    memberList.map((m) => m.id),
    {
      carry,
      holderId:
        holderOverride && memberList.some((m) => m.id === holderOverride)
          ? holderOverride
          : pickKasseHolder(carry, memberList),
    },
  );

  return { sb, group, coveredFrom, allMembers, memberList, result, truncated: loaded.truncated };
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

/** So viele Mitglieder je Abfrage: Alle Kennungen auf einmal sprengen ab gut 400 Mitgliedern die Adresslänge. */
const DEBT_MEMBER_CHUNK = 100;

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
  const ids = members.map((m) => m.id);
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += DEBT_MEMBER_CHUNK) chunks.push(ids.slice(i, i + DEBT_MEMBER_CHUNK));
  const results = await Promise.all(
    chunks.map((chunk) =>
      sb
        .from("debts")
        .select("id, from_member_id, to_member_id, amount_cents, created_at")
        .eq("status", "open")
        .in("from_member_id", chunk)
        .order("created_at", { ascending: true }),
    ),
  );
  const rows: DebtRow[] = [];
  for (const { data, error } of results) {
    if (error) throw new ApiError(500, "db_error", error.message);
    rows.push(...((data ?? []) as DebtRow[]));
  }
  rows.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id));
  return presentOpenDebts(rows, members, currency);
}

/** Summe dessen, was ein Mitglied aus abgeschlossenen Abrechnungen noch zu überweisen hat. */
export async function loadMyOpenDebtCents(sb: ReturnType<typeof supabaseService>, memberId: string): Promise<number> {
  const { data, error } = await sb.from("debts").select("amount_cents").eq("status", "open").eq("from_member_id", memberId);
  if (error) return 0; // Der Hinweis in der Kassenansicht ist nur ein Hinweis; die Abrechnung selbst meldet Fehler.
  return ((data ?? []) as { amount_cents: number }[]).reduce((sum, d) => sum + d.amount_cents, 0);
}

/** Lesezustand des aktuellen Abrechnungszeitraums, geteilt von Schnittstelle und Website. */
export async function getSettlementSnapshot(session: SessionPayload): Promise<SettlementSnapshot> {
  // Auch Lesen nur für aktive Mitglieder: Die Abrechnung zeigt Namen und PayPal-Links.
  await assertActiveMember(session);
  const period = await loadCurrentPeriod(session.slug);
  return presentPeriodFor(period, session.member_id, await loadOpenDebts(period.sb, period.allMembers, period.group.currency));
}

/** Wie presentPeriod, im Büro-Modus auf das beschränkt, was diese Person angeht. */
export function presentPeriodFor(period: CurrentPeriod, meId: string, openDebts: OpenDebt[]): SettlementSnapshot {
  const view = presentPeriod(period, meId, openDebts);
  return period.group.office_mode === true ? officeSettlement(view, meId) : view;
}

export function presentPeriod(period: CurrentPeriod, meId: string, openDebts: OpenDebt[]): SettlementSnapshot {
  const { group, coveredFrom, allMembers, memberList, result } = period;
  const byId = new Map(allMembers.map((m) => [m.id, m]));
  const activeIds = new Set(memberList.map((m) => m.id));
  const nameOf = (id: string | null) => (id ? (byId.get(id)?.name ?? FORMER_MEMBER) : null);

  return {
    covered_from: coveredFrom.toISOString(),
    // Ehemalige Mitglieder zählen nur noch mit, wenn bei ihnen ein Betrag offen ist.
    balances: result.balances
      .filter((b) => activeIds.has(b.member_id) || b.balance_cents !== 0)
      .map((b) => ({ ...b, name: nameOf(b.member_id) ?? FORMER_MEMBER })),
    transfers: result.transfers.map((t) => {
      const to = byId.get(t.to_member_id);
      const handle = to?.paypal_handle ?? null;
      return {
        ...t,
        from_name: nameOf(t.from_member_id) ?? FORMER_MEMBER,
        to_name: nameOf(t.to_member_id) ?? FORMER_MEMBER,
        paypal_url:
          handle && isValidPaypalHandle(handle)
            ? buildPaypalMeLink({ handle, amount_cents: t.amount_cents, currency: group.currency })
            : null,
      };
    }),
    open_debts: openDebts,
    kasse: {
      cents: result.kasse_cents,
      holder_id: result.kasse_holder_id,
      holder_name: nameOf(result.kasse_holder_id),
      after_cents: result.kasse_after_cents,
      holder_after_id: result.kasse_holder_after_id,
      holder_after_name: nameOf(result.kasse_holder_after_id),
    },
    is_admin: activeIds.has(meId) && byId.get(meId)?.role === "admin",
  };
}

/** PostgreSQL: Verletzung eines eindeutigen Index. */
const UNIQUE_VIOLATION = "23505";

/** Fehlt die Datenbankfunktion (Migration 20261219100000 nicht eingespielt)? */
export function isMissingFunction(code: string | undefined): boolean {
  return code === "PGRST202" || code === "42883";
}

/** Fehlt die Spalte carry (Migration 20261213100400 nicht eingespielt)? */
function isMissingColumn(code: string | undefined): boolean {
  return code === "42703" || code === "PGRST204";
}

const ALREADY_SETTLED = () =>
  new ApiError(409, "already_settled", "Diese Abrechnung wurde gerade schon abgeschlossen.");
const MIGRATION_MISSING = () =>
  new ApiError(500, "migration_missing", "Die Abrechnung ist gerade nicht möglich. Bitte melde dich beim Support.");

interface SettlementWrite {
  group_id: string;
  finalized_by_id: string;
  covered_from: string;
  covered_to: string;
  carry: CarryEntry[];
  transfers: { from_member_id: string; to_member_id: string; amount_cents: number }[];
}

/**
 * Schreibt Abrechnung und Überweisungen: einmal und ganz oder gar nicht.
 *
 * Normalfall: die Datenbankfunktion finalize_settlement (eine Transaktion). Ein
 * zweiter gleichzeitiger Abschluss scheitert am eindeutigen Index und wird zu 409.
 *
 * Fehlt die Funktion noch, schreiben wir wie früher in zwei Schritten, nehmen
 * die Abrechnung aber wieder zurück, wenn die Überweisungen scheitern. So bleibt
 * nie ein geschlossener Zeitraum ohne Überweisungen stehen.
 */
async function writeSettlement(sb: ReturnType<typeof supabaseService>, w: SettlementWrite): Promise<string> {
  const rpc = await sb.rpc("finalize_settlement", {
    p_group_id: w.group_id,
    p_finalized_by: w.finalized_by_id,
    p_covered_from: w.covered_from,
    p_covered_to: w.covered_to,
    p_carry: w.carry,
    p_transfers: w.transfers,
  });
  if (!rpc.error) {
    if (typeof rpc.data !== "string") throw new ApiError(500, "settlement_failed", "Settlement fehlgeschlagen");
    return rpc.data;
  }
  if (rpc.error.code === UNIQUE_VIOLATION) throw ALREADY_SETTLED();
  if (isMissingColumn(rpc.error.code)) throw MIGRATION_MISSING();
  if (!isMissingFunction(rpc.error.code)) throw new ApiError(500, "settlement_failed", rpc.error.message);

  // Übergang ohne Datenbankfunktion.
  const { data: settlement, error: sErr } = await sb
    .from("settlements")
    .insert({
      group_id: w.group_id,
      finalized_by_id: w.finalized_by_id,
      covered_from: w.covered_from,
      covered_to: w.covered_to,
      carry: w.carry,
    })
    .select("id")
    .single();
  if (sErr?.code === UNIQUE_VIOLATION) throw ALREADY_SETTLED();
  // Ohne die Spalte carry lieber abbrechen, als den Kassenbestand stillschweigend zu verlieren.
  if (isMissingColumn(sErr?.code)) throw MIGRATION_MISSING();
  if (sErr || !settlement) throw new ApiError(500, "settlement_failed", sErr?.message ?? "Settlement fehlgeschlagen");

  const { error: dErr } = await sb
    .from("debts")
    .insert(w.transfers.map((t) => ({ settlement_id: settlement.id, ...t })));
  if (dErr) {
    // Eigene, eben angelegte Zeile zurücknehmen: Der Zeitraum bleibt offen und lässt sich erneut abschließen.
    const { error: undoErr } = await sb.from("settlements").delete().eq("id", settlement.id);
    if (undoErr) console.error("[settlement] Abrechnung ohne Überweisungen ließ sich nicht zurücknehmen:", settlement.id);
    throw new ApiError(500, "db_error", dErr.message);
  }
  return settlement.id;
}

/**
 * Schließt den aktuellen Zeitraum ab (nur Admin).
 *
 * `kasseHolderId` übergibt die Kasse: Die genannte Person verwahrt sie künftig.
 * Wer sie bisher verwahrt hat, überweist ihr den Bestand; das erscheint als
 * gewöhnliche offene Überweisung.
 */
export async function finalizeSettlementCore(
  session: SessionPayload,
  opts: { kasseHolderId?: string | null } = {},
): Promise<{ settlement_id: string; transfers: number }> {
  await assertActiveMember(session);
  const coveredTo = new Date();
  const { sb, group, coveredFrom, memberList, result, truncated } = await loadCurrentPeriod(
    session.slug,
    coveredTo,
    opts.kasseHolderId,
  );

  const me = memberList.find((m) => m.id === session.member_id);
  if (me?.role !== "admin") throw new ApiError(403, "forbidden", "Nur Admins dürfen abrechnen");
  if (opts.kasseHolderId && !memberList.some((m) => m.id === opts.kasseHolderId)) {
    throw new ApiError(400, "invalid_holder", "Die Kasse kann nur ein aktives Mitglied verwahren.");
  }

  if (truncated) {
    // Lieber gar nicht abrechnen als mit abgeschnittenen Daten falsche Schulden erzeugen.
    throw new ApiError(500, "too_many_events", "Zu viele Buchungen für eine Abrechnung. Bitte melde dich beim Support.");
  }

  const { transfers, carry } = result;
  if (transfers.length === 0) {
    // Ohne Überweisung gäbe es nichts auszugleichen; der Zeitraum läuft einfach weiter.
    throw new ApiError(409, "nothing_to_settle", "Es gibt gerade nichts abzurechnen.");
  }

  const settlementId = await writeSettlement(sb, {
    group_id: group.id,
    finalized_by_id: session.member_id,
    covered_from: coveredFrom.toISOString(),
    covered_to: coveredTo.toISOString(),
    carry,
    transfers,
  });

  await logAudit({
    group_id: group.id,
    actor_id: session.member_id,
    action: "settlement_finalized",
    details: { transfers: transfers.length },
  });

  return { settlement_id: settlementId, transfers: transfers.length };
}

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
