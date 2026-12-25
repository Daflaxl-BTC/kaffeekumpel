/** Letzte abgeschlossene Abrechnungen einer Kasse als Übersicht, ohne Namen. */

import type { supabaseService } from "@/lib/supabase/server";
import { ApiError } from "@/lib/api/http";

export interface PastSettlement {
  id: string;
  finalized_at: string;
  transfers: number;
  total_cents: number;
  open: number;
}

export const PAST_SETTLEMENTS_SHOWN = 6;

export function summarizeSettlements(
  settlements: { id: string; finalized_at: string }[],
  debts: { settlement_id: string; amount_cents: number; status: string }[],
): PastSettlement[] {
  const byId = new Map(settlements.map((s) => [s.id, { ...s, transfers: 0, total_cents: 0, open: 0 }]));
  for (const d of debts) {
    const s = byId.get(d.settlement_id);
    if (!s) continue;
    s.transfers += 1;
    s.total_cents += d.amount_cents;
    if (d.status !== "paid") s.open += 1;
  }
  return [...byId.values()];
}

export async function loadPastSettlements(
  sb: ReturnType<typeof supabaseService>,
  groupId: string,
): Promise<PastSettlement[]> {
  const { data, error } = await sb
    .from("settlements")
    .select("id, finalized_at")
    .eq("group_id", groupId)
    .order("finalized_at", { ascending: false })
    .limit(PAST_SETTLEMENTS_SHOWN);
  if (error) throw new ApiError(500, "db_error", error.message);
  const settlements = (data ?? []) as { id: string; finalized_at: string }[];
  // Je Abrechnung eine Abfrage: Zusammen könnten sie mehr als 1000 Zeilen haben und würden abgeschnitten.
  const debts = await Promise.all(
    settlements.map((s) => sb.from("debts").select("settlement_id, amount_cents, status").eq("settlement_id", s.id)),
  );
  const rows = debts.flatMap((d) => {
    if (d.error) throw new ApiError(500, "db_error", d.error.message);
    return (d.data ?? []) as { settlement_id: string; amount_cents: number; status: string }[];
  });
  return summarizeSettlements(settlements, rows);
}
