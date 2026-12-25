/**
 * Büro-Modus: Was darf ein Mitglied über andere sehen?
 *
 * Eine Kaffeekasse im Betrieb darf nicht nebenbei festhalten, wer wann Pause
 * macht. Im Büro-Modus verlassen Kaffees anderer Personen den Server deshalb
 * gar nicht erst; die Oberfläche hat nichts zu verstecken. Reine Funktionen,
 * geteilt von Website und App-Schnittstelle.
 *
 *   - Kaffees anderer: fehlen im Verlauf, in der Live-Anzeige und im Live-Kanal.
 *   - Kaffeerunden: bleiben, mit Name und Uhrzeit. Wer ruft, will gehört werden.
 *   - Einkäufe, Putzen, Nachfüllen anderer: nur mit Datum, ohne Uhrzeit.
 *   - Stände und Überweisungen anderer: nur für die Verwaltung.
 *   - Rangliste, übliche Kaffeezeit kleiner Kassen, Sprachmodell: aus.
 */

import type { EventRow, OpenDebt, SettlementSnapshot } from "@/lib/api/types";
import type { ApiTask } from "@/lib/bounty/types";
import type { CleaningStatus } from "@/lib/cleaning";
import type { RecapInput } from "@/lib/recap/types";

/** Unter so vielen Mitgliedern verrät eine „übliche Kaffeezeit“ zu viel über Einzelne. */
export const MIN_MEMBERS_FOR_PATTERNS = 5;

const BERLIN = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Berlin",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const HOUR_MS = 3_600_000;

/** Millisekunden seit Mitternacht auf einer Uhr in Berlin. */
function berlinClockMs(t: Date): number {
  const parts: Record<string, number> = {};
  for (const p of BERLIN.formatToParts(t)) if (p.type !== "literal") parts[p.type] = Number.parseInt(p.value, 10);
  return ((parts.hour ?? 0) * 3600 + (parts.minute ?? 0) * 60 + (parts.second ?? 0)) * 1000;
}

/** Beginn des Tages (Europe/Berlin), an dem der Zeitpunkt liegt. Auch an den Tagen der Zeitumstellung. */
export function startOfBerlinDay(iso: string): Date {
  const t = new Date(iso);
  const guess = new Date(t.getTime() - berlinClockMs(t) - (t.getTime() % 1000));
  // Liegt zwischen Mitternacht und dem Zeitpunkt eine Umstellung, zeigt die Uhr jetzt 23 oder 1 Uhr.
  const clock = berlinClockMs(guess);
  if (clock === 0) return guess;
  return new Date(guess.getTime() + (clock > 12 * HOUR_MS ? HOUR_MS : -HOUR_MS));
}

/** Beginn des folgenden Tages. */
function nextBerlinDay(iso: string): Date {
  return startOfBerlinDay(new Date(startOfBerlinDay(iso).getTime() + 26 * HOUR_MS).toISOString());
}

/**
 * Verlauf aus Sicht eines Mitglieds. Eigene Buchungen bleiben unverändert. Die
 * Uhrzeit fremder Buchungen wird auf den Tagesbeginn gesetzt, aber nie vor den
 * Beginn des laufenden Zeitraums: Sonst sähe eine Buchung vom Tag der letzten
 * Abrechnung wie abgerechnet aus und ließe sich nicht mehr stornieren.
 */
export function officeEvents(events: EventRow[], meId: string, coveredFrom: string): EventRow[] {
  const from = Date.parse(coveredFrom);
  return events
    .filter((e) => e.member_id === meId || e.type !== "coffee")
    .map((e) => {
      if (e.member_id === meId || e.type === "round") return e;
      const real = Date.parse(e.created_at);
      const day = startOfBerlinDay(e.created_at).getTime();
      return { ...e, created_at: new Date(real > from ? Math.max(day, from + 1) : day).toISOString() };
    });
}

/**
 * Putzbörse: Wann genau jemand geputzt hat, ließe sich auch aus Fälligkeit und
 * nächster Erhöhung zurückrechnen (beides ist „erledigt um“ plus feste Stunden).
 * Deshalb stehen bei Aufgaben, die andere zuletzt erledigt haben, nur Tage. Was
 * gerade gilt (Zustand, Dankeschön, wer dran ist), hat der Server vorher genau
 * berechnet und bleibt unverändert.
 */
export function officeTasks(tasks: ApiTask[], meId: string): ApiTask[] {
  return tasks.map((t) => {
    if (!t.last_done_at || t.last_done_by?.member_id === meId) return t;
    return {
      ...t,
      last_done_at: startOfBerlinDay(t.last_done_at).toISOString(),
      // Noch nicht fällig: aufrunden, damit die Angabe nie in der Vergangenheit liegt.
      due_at: (t.state === "idle" ? nextBerlinDay(t.due_at) : startOfBerlinDay(t.due_at)).toISOString(),
      next_raise_at: null,
      assign_at: null,
    };
  });
}

/** Putzplan: Zeitpunkt der letzten Reinigung durch andere nur als Tag. */
export function officeCleaning(status: CleaningStatus, meId: string): CleaningStatus {
  if (!status.last_cleaned_at || status.last_cleaned_by?.id === meId) return status;
  return { ...status, last_cleaned_at: startOfBerlinDay(status.last_cleaned_at.toISOString()) };
}

/** Abrechnung aus Sicht eines einfachen Mitglieds: nur, was einen selbst betrifft. */
export function officeSettlement(view: SettlementSnapshot, meId: string): SettlementSnapshot {
  if (view.is_admin) return view;
  const mine = (t: { from_member_id: string; to_member_id: string }) => t.from_member_id === meId || t.to_member_id === meId;
  return {
    ...view,
    balances: view.balances.filter((b) => b.member_id === meId),
    transfers: view.transfers.filter(mine),
    open_debts: view.open_debts.filter((d: OpenDebt) => mine(d)),
  };
}

/** Rückblick: Summen der Kasse und die eigene Karte. Niemand sonst taucht mit Namen auf. */
export function officeRecap(recap: RecapInput, meId: string): RecapInput {
  return {
    ...recap,
    office_mode: true,
    members: recap.members.filter((m) => m.id === meId),
    stats: { ...recap.stats, top_drinker: null, top_buyer: null },
    transfers: [],
  };
}
