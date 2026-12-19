/**
 * Feste Kaffeezeiten lesen und speichern, geteilt von Website und Schnittstelle.
 */

import { randomUUID } from "node:crypto";
import { supabaseService } from "@/lib/supabase/server";
import type { SessionPayload } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { loadMemberContext } from "@/lib/api/context";
import { calendarLinks, type CalendarLinks } from "@/lib/calendar/token";
import {
  CoffeeTimesInputSchema,
  mergeCoffeeTimes,
  parseCoffeeTimes,
  type CoffeeTime,
  type CoffeeTimesInput,
} from "@/lib/calendar/times";

export interface CoffeeTimesState {
  times: CoffeeTime[];
  calendar: CalendarLinks;
}

export async function getCoffeeTimes(session: SessionPayload): Promise<CoffeeTimesState> {
  const { group } = await loadMemberContext(session);
  return { times: parseCoffeeTimes(group.coffee_times), calendar: calendarLinks(group.slug, group.id) };
}

/** Ersetzt die Liste. Jedes aktive Mitglied darf: Eine Kaffeezeit ist eine Einladung, keine Einstellung. */
export async function saveCoffeeTimes(session: SessionPayload, input: CoffeeTimesInput): Promise<CoffeeTimesState> {
  const parsed = CoffeeTimesInputSchema.parse(input);
  const { group } = await loadMemberContext(session);

  const times = mergeCoffeeTimes(parseCoffeeTimes(group.coffee_times), parsed.times, new Date(), () =>
    randomUUID().replace(/-/g, "").slice(0, 10),
  );

  const { error } = await supabaseService().from("groups").update({ coffee_times: times }).eq("id", group.id);
  if (error) {
    if (error.code === "42703" || error.code === "PGRST204") {
      // Spalte fehlt (Migration 20261218100000 nicht eingespielt).
      throw new ApiError(500, "migration_missing", "Kaffeezeiten lassen sich gerade nicht speichern. Bitte melde dich beim Support.");
    }
    throw new ApiError(500, "db_error", error.message);
  }
  return { times, calendar: calendarLinks(group.slug, group.id) };
}
