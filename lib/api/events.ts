/**
 * Event-Kernlogik — bündelt tapEvent (coffee/cleaning/refill) und addPurchase
 * (purchase mit Produkt-Upsert). Geteilt von Web-Actions und /api/v1-Routes.
 */

import { z } from "zod";
import { supabaseService } from "@/lib/supabase/server";
import type { SessionPayload } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { loadMemberContext } from "@/lib/api/context";
import { UNIQUE_VIOLATION } from "@/lib/api/member-names";

export const EventInputSchema = z.discriminatedUnion("type", [
  z.object({ type: z.enum(["coffee", "cleaning", "refill"]) }),
  z.object({
    type: z.literal("purchase"),
    productName: z.string().trim().min(1).max(60),
    amountEuro: z.coerce.number().min(0.01).max(10000),
    note: z.string().max(200).optional(),
  }),
]);
export type EventInput = z.infer<typeof EventInputSchema>;

/** Höchstbetrag je Einkauf. Größere Beträge sind in einer Kaffeekasse unplausibel und ein Missbrauchsweg. */
export const MAX_PURCHASE_CENTS = 50_000;
/** Buchungsbremse je Mitglied: so viel tippt niemand von Hand. */
export const MAX_EVENTS_PER_MINUTE = 10;
export const MAX_EVENTS_PER_DAY = 100;

export function purchaseTooHigh(amountEuro: number): boolean {
  return Math.round(amountEuro * 100) > MAX_PURCHASE_CENTS;
}

export type BrakeDecision = { allowed: true } | { allowed: false; reason: "minute" | "day" };

/** Reine Entscheidung der Buchungsbremse aus den Zählern der letzten Minute und des letzten Tages. */
export function decideEventBrake(lastMinute: number, lastDay: number): BrakeDecision {
  if (lastMinute >= MAX_EVENTS_PER_MINUTE) return { allowed: false, reason: "minute" };
  if (lastDay >= MAX_EVENTS_PER_DAY) return { allowed: false, reason: "day" };
  return { allowed: true };
}

async function enforceEventBrake(session: SessionPayload, now: Date): Promise<void> {
  const sb = supabaseService();
  const count = (sinceMs: number) =>
    sb
      .from("events")
      .select("id", { count: "exact", head: true })
      .eq("member_id", session.member_id)
      .gt("created_at", new Date(now.getTime() - sinceMs).toISOString());
  const [minute, day] = await Promise.all([count(60_000), count(24 * 60 * 60_000)]);
  // Zählen ist eine Bremse, keine Voraussetzung: Fehlt die Antwort, bucht es trotzdem.
  if (minute.error || day.error) {
    console.error("[events] Buchungsbremse nicht prüfbar:", minute.error?.code ?? day.error?.code);
    return;
  }
  const decision = decideEventBrake(minute.count ?? 0, day.count ?? 0);
  if (!decision.allowed) {
    throw new ApiError(
      429,
      "too_many_events",
      decision.reason === "minute"
        ? "Das waren gerade sehr viele Buchungen auf einmal. Bitte warte kurz."
        : "Für heute sind es schon sehr viele Buchungen. Morgen geht es weiter; bei einem Fehler hilft eure Verwaltung.",
      { retry_after_seconds: decision.reason === "minute" ? 60 : 3600 },
    );
  }
}

export async function createEvent(session: SessionPayload, input: EventInput, now: Date = new Date()): Promise<void> {
  const { group } = await loadMemberContext(session);
  if (input.type === "purchase" && purchaseTooHigh(input.amountEuro)) {
    throw new ApiError(422, "amount_too_high", "Ein Einkauf darf höchstens 500 € betragen.");
  }
  await enforceEventBrake(session, now);
  const sb = supabaseService();

  if (input.type !== "purchase") {
    const { error } = await sb.from("events").insert({
      group_id: session.group_id,
      member_id: session.member_id,
      type: input.type,
      // Der Preis von jetzt gehört zur Buchung: Eine spätere Preisänderung verteuert keinen alten Kaffee.
      ...(input.type === "coffee" ? { cost_cents: group.coffee_price_cents } : {}),
    });
    if (error) throw new ApiError(500, "db_error", error.message);
    return;
  }

  // Produkt je (Kasse + Name) anlegen, falls es fehlt.
  const findProduct = async () => {
    const { data } = await sb
      .from("products")
      .select("id")
      .eq("group_id", session.group_id)
      .eq("name", input.productName)
      .maybeSingle();
    return (data as { id: string } | null)?.id ?? null;
  };

  let productId = await findProduct();
  if (!productId) {
    const { data: created, error: pErr } = await sb
      .from("products")
      .insert({ group_id: session.group_id, name: input.productName })
      .select("id")
      .single();
    // Zwei tragen dasselbe neue Produkt gleichzeitig ein: Der andere war schneller, also seins nehmen.
    if (pErr?.code === UNIQUE_VIOLATION) productId = await findProduct();
    else if (pErr || !created) throw new ApiError(500, "db_error", pErr?.message ?? "Produkt-Anlage fehlgeschlagen");
    else productId = (created as { id: string }).id;
    if (!productId) throw new ApiError(500, "db_error", "Produkt nicht gefunden");
  }

  const cost_cents = Math.round(input.amountEuro * 100);
  const { error } = await sb.from("events").insert({
    group_id: session.group_id,
    member_id: session.member_id,
    type: "purchase",
    product_id: productId,
    cost_cents,
    note: input.note ?? null,
  });
  if (error) throw new ApiError(500, "db_error", error.message);
}
