/**
 * Einstellungen der Kasse (nur Admin): Putzbörse, Tassenpreis, Kostenrechner,
 * Maschinenmodell. Geteilt von Web-Action und PATCH /api/v1/groups/:slug/settings.
 */

import { z } from "zod";
import { supabaseService } from "@/lib/supabase/server";
import type { SessionPayload } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { loadMemberContext, requireAdmin, toGroupBlock } from "@/lib/api/context";
import { isSchemaMissing } from "@/lib/db/errors";
import { seedDefaultTasks } from "@/lib/bounty/seed";
import type { GroupBlock, GroupRow } from "@/lib/api/types";

const cents = (max: number) => z.number().int().min(0).max(max);

/** Beliebige Teilmenge; unbekannte Felder werden ignoriert. Geld in Cents, Gewicht in Gramm. */
export const SettingsSchema = z
  .object({
    bounty_enabled: z.boolean(),
    coffee_price_cents: cents(10_000),
    machine_model: z
      .string()
      .trim()
      .max(80)
      .transform((v) => (v.length === 0 ? null : v))
      .nullable(),
    machine_price_cents: cents(5_000_000).nullable(),
    machine_lifetime_cups: z.number().int().min(1).max(1_000_000).nullable(),
    beans_price_cents_per_kg: cents(100_000).nullable(),
    grams_per_cup: z.number().int().min(1).max(50).nullable(),
    extras_cents_per_cup: cents(1_000).nullable(),
    open_join: z.boolean(),
  })
  .partial();
export type SettingsInput = z.infer<typeof SettingsSchema>;

const NEW_COLUMNS: (keyof SettingsInput)[] = [
  "bounty_enabled",
  "machine_model",
  "machine_price_cents",
  "machine_lifetime_cups",
  "beans_price_cents_per_kg",
  "grams_per_cup",
  "extras_cents_per_cup",
  "open_join",
];

export async function updateSettingsCore(session: SessionPayload, raw: unknown): Promise<GroupBlock> {
  const input = SettingsSchema.parse(raw);
  const patch: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) patch[key] = value;
  }
  if (Object.keys(patch).length === 0) {
    throw new ApiError(422, "invalid_input", "Keine Einstellung angegeben.");
  }

  const { group, me } = await loadMemberContext(session);
  requireAdmin(me);

  const sb = supabaseService();
  const { data, error } = await sb.from("groups").update(patch).eq("id", group.id).select("*").single();
  if (error || !data) {
    const touchesNew = NEW_COLUMNS.some((k) => k in patch);
    if (touchesNew && isSchemaMissing(error)) {
      throw new ApiError(503, "feature_unavailable", "Diese Einstellung ist gerade nicht verfügbar.");
    }
    throw new ApiError(500, "db_error", error?.message ?? "Einstellungen konnten nicht gespeichert werden");
  }
  const updated = data as GroupRow;

  // Putzbörse eingeschaltet: Standardaufgaben anlegen, falls noch keine da sind (idempotent).
  if (input.bounty_enabled === true) {
    await seedDefaultTasks(group.id);
  }

  return toGroupBlock(updated);
}
