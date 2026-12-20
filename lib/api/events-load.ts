/**
 * Lädt Events einer Kasse seitenweise. PostgREST liefert höchstens 1000 Zeilen
 * je Anfrage; ohne Blättern würden Salden großer Kassen still abgeschnitten.
 *
 * Bewusst `select("*")`: So funktioniert die Abfrage auch, solange die neuen
 * Spalten task_id / reward_cents / voided_at noch nicht existieren (Migration offen).
 *
 * Stornierte Buchungen bleiben in der Datenbank (Verlauf, Jahresrückblick),
 * zählen aber nirgends mit: loadEventsAfter lässt sie aus.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { EventRow } from "@/lib/api/types";

const PAGE = 1000;
const DEFAULT_CAP = 20_000;

type RawEvent = Omit<EventRow, "task_id" | "reward_cents" | "voided_at"> & {
  task_id?: string | null;
  reward_cents?: number | null;
  voided_at?: string | null;
  voided_by?: string | null;
};

/** Füllt die neuen Felder mit null auf, falls die Spalten noch fehlen. voided_by bleibt intern. */
export function normalizeEvent(raw: RawEvent): EventRow {
  const { voided_by: _voidedBy, ...rest } = raw;
  void _voidedBy;
  return {
    ...rest,
    task_id: raw.task_id ?? null,
    reward_cents: typeof raw.reward_cents === "number" ? raw.reward_cents : null,
    voided_at: typeof raw.voided_at === "string" ? raw.voided_at : null,
  };
}

/** Gültige Buchung: nicht storniert. */
export function isLiveEvent(e: { voided_at?: string | null }): boolean {
  return !e.voided_at;
}

export interface LoadedEvents {
  events: EventRow[];
  /** true, wenn mehr Events existieren als geladen wurden (Obergrenze erreicht). */
  truncated: boolean;
}

/**
 * Events mit created_at > `afterIso` (und optional <= `untilIso`), neueste zuerst.
 */
export async function loadEventsAfter(
  sb: SupabaseClient,
  groupId: string,
  afterIso: string,
  untilIso: string | null = null,
  cap: number = DEFAULT_CAP,
): Promise<LoadedEvents> {
  const page = (from: number, withCount: boolean) => {
    let q = sb
      .from("events")
      .select("*", withCount ? { count: "exact" } : undefined)
      .eq("group_id", groupId)
      .gt("created_at", afterIso);
    if (untilIso) q = q.lte("created_at", untilIso);
    return q
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + PAGE - 1);
  };

  const first = await page(0, true);
  if (first.error) throw new Error(first.error.message);
  const rows = ((first.data ?? []) as RawEvent[]).map(normalizeEvent);
  const total = first.count ?? rows.length;
  if (rows.length < PAGE || total <= PAGE) return { events: rows.filter(isLiveEvent), truncated: false };

  const wanted = Math.min(total, cap);
  const offsets: number[] = [];
  for (let from = PAGE; from < wanted; from += PAGE) offsets.push(from);
  const rest = await Promise.all(offsets.map((from) => page(from, false)));
  for (const r of rest) {
    if (r.error) throw new Error(r.error.message);
    rows.push(...((r.data ?? []) as RawEvent[]).map(normalizeEvent));
  }
  return { events: rows.filter(isLiveEvent), truncated: total > cap };
}
