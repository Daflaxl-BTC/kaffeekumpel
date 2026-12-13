/**
 * Putzbörse einrichten.
 *
 *   seedDefaultTasks(groupId)      legt die drei Standardaufgaben an (idempotent)
 *   initBountyForNewGroup(groupId) für NEUE Kassen: Schalter an + Standardaufgaben
 *
 * Beide laufen über service_role. `initBountyForNewGroup` wirft nie: Fehlen die
 * Migrationen noch, bleibt die neue Kasse einfach ohne Putzbörse.
 */

import { supabaseService } from "@/lib/supabase/server";
import { DEFAULT_TASKS } from "./logic";
import { insertTasksIfMissing } from "./store";

/** Legt fehlende Standardaufgaben an. Gibt die Zahl der neu angelegten zurück. */
export async function seedDefaultTasks(groupId: string): Promise<number> {
  return insertTasksIfMissing(groupId, DEFAULT_TASKS);
}

/**
 * Neue Kasse: Putzbörse einschalten und Standardaufgaben anlegen.
 * Gibt true zurück, wenn beides geklappt hat.
 */
export async function initBountyForNewGroup(groupId: string): Promise<boolean> {
  try {
    const sb = supabaseService();
    const [flag, seeded] = await Promise.all([
      sb.from("groups").update({ bounty_enabled: true }).eq("id", groupId),
      seedDefaultTasks(groupId).then(
        () => true,
        () => false,
      ),
    ]);
    if (flag.error) {
      console.warn("[bounty] Putzbörse für neue Kasse nicht eingeschaltet:", flag.error.message);
      return false;
    }
    return seeded;
  } catch (err) {
    console.warn("[bounty] initBountyForNewGroup:", err instanceof Error ? err.message : err);
    return false;
  }
}
