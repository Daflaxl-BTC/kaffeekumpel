/**
 * Feste Kaffeezeiten einer Kasse: Jemand trägt sie ein, alle bekommen sie über
 * das Kalenderabo. Reine Logik, ohne Datenbank.
 *
 * Zeitzone: wie der Planer, Europe/Berlin.
 */

import { z } from "zod";
import { formatSlotTime } from "@/lib/insights/planner";

export const MAX_COFFEE_TIMES = 10;
export const COFFEE_TIME_MINUTES = 15;

export interface CoffeeTime {
  id: string;
  /** ISO-Wochentage: 1 = Montag … 7 = Sonntag, aufsteigend, ohne Dubletten. */
  weekdays: number[];
  /** Beginn in Minuten seit Mitternacht (Ortszeit), in Schritten von 5. */
  start_minute: number;
  /** ISO-Zeitpunkt des Anlegens; daraus ergibt sich der erste Termin. */
  created_at: string;
}

const WeekdaysSchema = z
  .array(z.number().int().min(1).max(7))
  .min(1, "Wähl mindestens einen Wochentag.")
  .max(7)
  .transform((days) => [...new Set(days)].sort((a, b) => a - b));

const StartMinuteSchema = z
  .number()
  .int()
  .min(0)
  .max(24 * 60 - 5)
  .refine((m) => m % 5 === 0, "Bitte in Schritten von 5 Minuten.");

export const CoffeeTimeInputSchema = z.object({
  id: z.string().min(1).max(40).optional(),
  weekdays: WeekdaysSchema,
  start_minute: StartMinuteSchema,
  created_at: z.string().datetime({ offset: true }).optional(),
});

export const CoffeeTimesInputSchema = z.object({
  times: z.array(CoffeeTimeInputSchema).max(MAX_COFFEE_TIMES, `Höchstens ${MAX_COFFEE_TIMES} feste Kaffeezeiten.`),
});

export type CoffeeTimesInput = z.infer<typeof CoffeeTimesInputSchema>;

/** Liest gespeicherte Zeiten tolerant: Unbrauchbares wird verworfen. */
export function parseCoffeeTimes(raw: unknown): CoffeeTime[] {
  if (!Array.isArray(raw)) return [];
  const out: CoffeeTime[] = [];
  for (const item of raw) {
    const parsed = CoffeeTimeInputSchema.safeParse(item);
    if (!parsed.success || !parsed.data.id || !parsed.data.created_at) continue;
    out.push({
      id: parsed.data.id,
      weekdays: parsed.data.weekdays,
      start_minute: parsed.data.start_minute,
      created_at: parsed.data.created_at,
    });
    if (out.length === MAX_COFFEE_TIMES) break;
  }
  return sortCoffeeTimes(out);
}

export function sortCoffeeTimes(times: CoffeeTime[]): CoffeeTime[] {
  return [...times].sort(
    (a, b) => a.weekdays[0]! - b.weekdays[0]! || a.start_minute - b.start_minute || a.id.localeCompare(b.id),
  );
}

/**
 * Führt eine Eingabe mit dem Bestand zusammen: Bekannte Einträge behalten ID und
 * Anlagedatum (damit der Termin im Kalender derselbe bleibt), neue bekommen beides.
 * Gleiche Zeit am selben Wochentag gibt es nur einmal.
 */
export function mergeCoffeeTimes(
  existing: CoffeeTime[],
  input: CoffeeTimesInput["times"],
  now: Date,
  newId: () => string,
): CoffeeTime[] {
  const byId = new Map(existing.map((t) => [t.id, t]));
  const seen = new Set<string>();
  const out: CoffeeTime[] = [];
  for (const item of input) {
    const key = `${item.weekdays.join("")}@${item.start_minute}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const known = item.id ? byId.get(item.id) : undefined;
    const unchanged =
      known && known.start_minute === item.start_minute && known.weekdays.join("") === item.weekdays.join("");
    out.push(
      unchanged
        ? known
        : { id: newId(), weekdays: item.weekdays, start_minute: item.start_minute, created_at: now.toISOString() },
    );
  }
  return sortCoffeeTimes(out);
}

const ADVERB = ["montags", "dienstags", "mittwochs", "donnerstags", "freitags", "samstags", "sonntags"];

/** [1,3] → "montags und mittwochs"; Mo bis Fr → "werktags"; alle → "täglich". */
export function weekdaysPhrase(weekdays: number[]): string {
  const key = weekdays.join("");
  if (key === "1234567") return "täglich";
  if (key === "12345") return "werktags";
  const words = weekdays.map((d) => ADVERB[d - 1]!);
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")} und ${words[words.length - 1]}`;
}

/** "werktags um 9:30 Uhr" */
export function coffeeTimePhrase(time: Pick<CoffeeTime, "weekdays" | "start_minute">): string {
  return `${weekdaysPhrase(time.weekdays)} um ${formatSlotTime(time.start_minute)} Uhr`;
}

/** Ein Satz für den Hinweis in der Kasse. */
export function coffeeTimesSentence(times: CoffeeTime[]): string | null {
  if (times.length === 0) return null;
  const first = coffeeTimePhrase(times[0]!);
  if (times.length === 1) return `Feste Kaffeezeit: ${first}`;
  return `Feste Kaffeezeiten: ${first} und ${times.length - 1} weitere`;
}
