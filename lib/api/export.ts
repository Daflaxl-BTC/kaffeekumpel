/**
 * Tabellen für die Buchhaltung (nur Verwaltung) und die eigenen Daten für
 * jedes Mitglied (Art. 15 und 20 DSGVO).
 *
 * Die Tabellen enthalten Stände, Abrechnungen und Einkäufe, aber nirgends,
 * wer wann wie viele Kaffees getrunken hat. Das gilt mit und ohne Büro-Modus.
 */

import { supabaseService } from "@/lib/supabase/server";
import type { SessionPayload } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { loadMemberContext, requireAdmin } from "@/lib/api/context";
import { loadCurrentPeriod } from "@/lib/api/settlement";
import { FORMER_MEMBER } from "@/lib/api/former-member";
import { logAudit } from "@/lib/api/audit";
import { toCsv, type CsvCell } from "@/lib/csv";
import type { GroupRow } from "@/lib/api/types";

export const EXPORT_KINDS = ["stand", "abrechnungen", "einkaeufe"] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];

export function isExportKind(v: unknown): v is ExportKind {
  return typeof v === "string" && (EXPORT_KINDS as readonly string[]).includes(v);
}

type Sb = ReturnType<typeof supabaseService>;
const PAGE = 1000;

/** Liest alle Seiten: Die Datenbankschnittstelle liefert höchstens 1000 Zeilen je Anfrage. */
async function readAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new ApiError(500, "db_error", error.message);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

async function loadNames(sb: Sb, groupId: string): Promise<(id: string | null) => string> {
  const rows = await readAll<{ id: string; name: string }>((a, b) =>
    sb.from("members").select("id, name").eq("group_id", groupId).order("id").range(a, b),
  );
  const names = new Map(rows.map((m) => [m.id, m.name]));
  return (id) => (id ? (names.get(id) ?? FORMER_MEMBER) : FORMER_MEMBER);
}

async function exportStand(slug: string): Promise<string> {
  const period = await loadCurrentPeriod(slug);
  if (period.truncated) throw new ApiError(500, "too_many_events", "Zu viele Buchungen für eine Tabelle.");
  const byId = new Map(period.allMembers.map((m) => [m.id, m]));
  const active = new Set(period.memberList.map((m) => m.id));
  const held = new Map(period.result.kasse_held.map((h) => [h.member_id, h.cents]));
  const rows: CsvCell[][] = period.result.balances
    .filter((b) => active.has(b.member_id) || b.balance_cents !== 0 || held.has(b.member_id))
    .map((b) => ({ name: byId.get(b.member_id)?.name ?? FORMER_MEMBER, id: b.member_id, cents: b.balance_cents }))
    .sort((a, b) => a.name.localeCompare(b.name, "de"))
    .map((r) => [r.name, { cents: r.cents }, { cents: held.get(r.id) ?? 0 }, active.has(r.id) ? "aktiv" : "ehemalig"]);
  return toCsv(["Mitglied", `Stand in ${period.group.currency}`, `Verwahrt aus der Kasse in ${period.group.currency}`, "Status"], rows);
}

interface SettlementRow {
  id: string;
  covered_from: string;
  covered_to: string;
  finalized_at: string;
}
interface DebtExportRow {
  settlement_id: string;
  from_member_id: string;
  to_member_id: string;
  amount_cents: number;
  status: string;
  paid_at: string | null;
}

const SETTLEMENT_CHUNK = 100;

/** Alle Abrechnungen samt Überweisungen, älteste zuerst. */
export async function loadSettlementHistory(
  sb: Sb,
  groupId: string,
): Promise<{ settlements: SettlementRow[]; debts: Map<string, DebtExportRow[]> }> {
  const settlements = await readAll<SettlementRow>((a, b) =>
    sb
      .from("settlements")
      .select("id, covered_from, covered_to, finalized_at")
      .eq("group_id", groupId)
      .order("finalized_at", { ascending: true })
      .range(a, b),
  );
  const debts = new Map<string, DebtExportRow[]>();
  for (let i = 0; i < settlements.length; i += SETTLEMENT_CHUNK) {
    const ids = settlements.slice(i, i + SETTLEMENT_CHUNK).map((s) => s.id);
    const rows = await readAll<DebtExportRow>((a, b) =>
      sb
        .from("debts")
        .select("id, settlement_id, from_member_id, to_member_id, amount_cents, status, paid_at")
        .in("settlement_id", ids)
        .order("id")
        .range(a, b),
    );
    for (const d of rows) debts.set(d.settlement_id, [...(debts.get(d.settlement_id) ?? []), d]);
  }
  return { settlements, debts };
}

async function exportSettlements(sb: Sb, group: GroupRow): Promise<string> {
  const [{ settlements, debts }, nameOf] = await Promise.all([
    loadSettlementHistory(sb, group.id),
    loadNames(sb, group.id),
  ]);
  const rows: CsvCell[][] = settlements.flatMap((s) =>
    (debts.get(s.id) ?? [])
      .sort((a, b) => b.amount_cents - a.amount_cents)
      .map((d): CsvCell[] => [
        { iso: s.finalized_at },
        { iso: s.covered_from },
        { iso: s.covered_to },
        nameOf(d.from_member_id),
        nameOf(d.to_member_id),
        { cents: d.amount_cents },
        d.status === "paid" ? "bezahlt" : "offen",
        { iso: d.paid_at },
      ]),
  );
  return toCsv(
    ["Abgerechnet am", "Zeitraum von", "Zeitraum bis", "Von", "An", `Betrag in ${group.currency}`, "Status", "Bezahlt am"],
    rows,
  );
}

async function exportPurchases(sb: Sb, group: GroupRow): Promise<string> {
  type Row = {
    id: string;
    member_id: string;
    type: string;
    product_id: string | null;
    cost_cents: number | null;
    note: string | null;
    created_at: string;
    voided_at?: string | null;
  };
  const [rows, products, nameOf] = await Promise.all([
    readAll<Row>((a, b) =>
      sb
        .from("events")
        .select("*")
        .eq("group_id", group.id)
        .in("type", ["purchase", "refill"])
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(a, b),
    ),
    readAll<{ id: string; name: string }>((a, b) =>
      sb.from("products").select("id, name").eq("group_id", group.id).order("id").range(a, b),
    ),
    loadNames(sb, group.id),
  ]);
  const product = new Map(products.map((p) => [p.id, p.name]));
  return toCsv(
    ["Datum", "Eingekauft von", "Artikel", `Betrag in ${group.currency}`, "Notiz", "Status"],
    rows
      .filter((e) => (e.cost_cents ?? 0) > 0)
      .map((e): CsvCell[] => [
        { iso: e.created_at },
        nameOf(e.member_id),
        (e.product_id && product.get(e.product_id)) || (e.type === "refill" ? "Nachgefüllt" : "Einkauf"),
        { cents: e.cost_cents ?? 0 },
        e.note ?? "",
        e.voided_at ? "storniert, zählt nicht" : "gültig",
      ]),
  );
}

/** GET /api/v1/groups/:slug/export?art=stand|abrechnungen|einkaeufe (nur Verwaltung). */
export async function exportCsvCore(session: SessionPayload, kind: ExportKind): Promise<{ filename: string; csv: string }> {
  const { group, me } = await loadMemberContext(session);
  requireAdmin(me);
  const sb = supabaseService();
  const csv =
    kind === "stand"
      ? await exportStand(group.slug)
      : kind === "abrechnungen"
        ? await exportSettlements(sb, group)
        : await exportPurchases(sb, group);
  await logAudit({ group_id: group.id, actor_id: me.id, action: "data_exported" });
  const day = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  return { filename: `kaffeekumpel-${group.slug}-${kind}-${day}.csv`, csv };
}

export interface MyDataExport {
  hinweis: string;
  erstellt_am: string;
  kasse: { kuerzel: string; name: string; waehrung: string };
  mitglied: {
    name: string;
    email: string | null;
    paypal_name: string | null;
    rolle: string;
    beigetreten_am: string;
    zuletzt_gesehen_am: string | null;
  };
  buchungen: {
    art: string;
    zeitpunkt: string;
    artikel: string | null;
    betrag_cent: number | null;
    dankeschoen_cent: number | null;
    notiz: string | null;
    storniert_am: string | null;
  }[];
  ueberweisungen: { richtung: "zu zahlen" | "zu bekommen"; betrag_cent: number; status: string; erstellt_am: string; bezahlt_am: string | null }[];
}

/** GET /api/v1/groups/:slug/me/export: eigenes Profil, eigene Buchungen und Überweisungen. Andere kommen darin nicht vor. */
export async function exportMyDataCore(session: SessionPayload, now: Date = new Date()): Promise<MyDataExport> {
  const { group, me } = await loadMemberContext(session);
  const sb = supabaseService();
  type E = {
    type: string;
    created_at: string;
    product_id: string | null;
    cost_cents: number | null;
    reward_cents?: number | null;
    note: string | null;
    voided_at?: string | null;
  };
  type D = { from_member_id: string; amount_cents: number; status: string; created_at: string; paid_at: string | null };
  const [events, debts, products] = await Promise.all([
    readAll<E>((a, b) =>
      sb
        .from("events")
        .select("*")
        .eq("group_id", group.id)
        .eq("member_id", me.id)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(a, b),
    ),
    readAll<D>((a, b) =>
      sb
        .from("debts")
        .select("id, from_member_id, amount_cents, status, created_at, paid_at")
        .or(`from_member_id.eq.${me.id},to_member_id.eq.${me.id}`)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(a, b),
    ),
    readAll<{ id: string; name: string }>((a, b) =>
      sb.from("products").select("id, name").eq("group_id", group.id).order("id").range(a, b),
    ),
  ]);
  const product = new Map(products.map((p) => [p.id, p.name]));
  return {
    hinweis:
      "Deine Angaben in dieser Kasse: Profil, Buchungen und Überweisungen. Beträge in Cent, Zeitpunkte in UTC. Bei Überweisungen steht die Gegenseite nicht dabei, weil das Daten anderer Personen sind. Für eine förmliche Auskunft nach Art. 15 DSGVO schreib an felix.ventures.contact@proton.me.",
    erstellt_am: now.toISOString(),
    kasse: { kuerzel: group.slug, name: group.name, waehrung: group.currency },
    mitglied: {
      name: me.name,
      email: me.email ?? null,
      paypal_name: me.paypal_handle ?? null,
      rolle: me.role === "admin" ? "Verwaltung" : "Mitglied",
      beigetreten_am: me.created_at,
      zuletzt_gesehen_am: me.last_seen_at ?? null,
    },
    buchungen: events.map((e) => ({
      art: e.type,
      zeitpunkt: e.created_at,
      artikel: e.product_id ? (product.get(e.product_id) ?? null) : null,
      betrag_cent: e.cost_cents ?? null,
      dankeschoen_cent: e.reward_cents ?? null,
      notiz: e.note ?? null,
      storniert_am: e.voided_at ?? null,
    })),
    ueberweisungen: debts.map((d) => ({
      richtung: d.from_member_id === me.id ? "zu zahlen" : "zu bekommen",
      betrag_cent: d.amount_cents,
      status: d.status === "paid" ? "bezahlt" : "offen",
      erstellt_am: d.created_at,
      bezahlt_am: d.paid_at ?? null,
    })),
  };
}
