/**
 * Namen je Kasse sind eindeutig, auch über entfernte Mitglieder hinweg (deren
 * Buchungen behalten den Namen). Damit jemand nach dem Entfernen unter seinem
 * Namen zurückkommen kann, tritt der frühere Eintrag beiseite: aus „Tom“ wird
 * „Tom (früher)“. Der frühere Stand geht dabei nicht auf die neue Person über.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "@/lib/api/http";

const MAX_NAME = 50;
export const UNIQUE_VIOLATION = "23505";

export const nameTaken = () =>
  new ApiError(409, "name_taken", "Diesen Namen gibt es in der Kasse schon. Bitte wähl einen anderen.");

/** „Tom“ → „Tom (früher)“, „Tom (früher 2)“ …, höchstens 50 Zeichen. */
export function formerAlias(name: string, attempt: number): string {
  const suffix = attempt <= 1 ? " (früher)" : ` (früher ${attempt})`;
  return `${name.slice(0, MAX_NAME - suffix.length).trimEnd()}${suffix}`;
}

/** Macht den Namen frei, falls ihn nur ein entferntes Mitglied trägt. true = jetzt frei. */
export async function freeFormerName(sb: SupabaseClient, groupId: string, name: string): Promise<boolean> {
  const { data: former } = await sb
    .from("members")
    .select("id")
    .eq("group_id", groupId)
    .eq("name", name)
    .eq("active", false)
    .maybeSingle();
  if (!former) return false;
  for (let attempt = 1; attempt <= 9; attempt++) {
    const { error } = await sb
      .from("members")
      .update({ name: formerAlias(name, attempt) })
      .eq("id", (former as { id: string }).id)
      .eq("active", false);
    if (!error) return true;
    if (error.code !== UNIQUE_VIOLATION) return false;
  }
  return false;
}
