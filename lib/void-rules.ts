/**
 * Regeln fürs Stornieren, ohne Datenbank: geteilt von Server (lib/api/void.ts)
 * und Oberfläche (Storno-Knopf im Verlauf). Der Server prüft immer selbst.
 */

export interface VoidCandidate {
  member_id: string;
  created_at: string;
  task_id: string | null;
  voided_at: string | null;
}

export type VoidDecision =
  | { allowed: true }
  | { allowed: false; status: number; code: string; message: string };

/**
 * Darf diese Person diese Buchung stornieren? Reine Regel, ohne Datenbank.
 * `coveredFrom`: Beginn des laufenden Zeitraums. Ältere Buchungen sind abgerechnet.
 */
export function decideVoid(
  event: VoidCandidate,
  me: { id: string; role: string },
  coveredFrom: Date,
): VoidDecision {
  if (event.voided_at) {
    return { allowed: false, status: 409, code: "already_voided", message: "Diese Buchung ist schon storniert." };
  }
  if (event.member_id !== me.id && me.role !== "admin") {
    return {
      allowed: false,
      status: 403,
      code: "forbidden",
      message: "Fremde Buchungen kann nur eure Verwaltung stornieren.",
    };
  }
  if (Date.parse(event.created_at) <= coveredFrom.getTime()) {
    return {
      allowed: false,
      status: 409,
      code: "already_settled",
      message: "Diese Buchung ist schon abgerechnet und lässt sich nicht mehr stornieren.",
    };
  }
  if (event.task_id) {
    return {
      allowed: false,
      status: 409,
      code: "task_event",
      message: "Erledigte Aufgaben der Putzbörse lassen sich hier nicht stornieren.",
    };
  }
  return { allowed: true };
}

/** Darf im Verlauf ein Storno-Knopf stehen? Spiegelt decideVoid, plus: Kaffeerunden kosten nichts. */
export function canOfferVoid(
  e: { member_id: string; created_at: string; voided_at?: string | null; task_id?: string | null; type: string },
  viewer: { meId: string; isAdmin: boolean; coveredFrom: string },
): boolean {
  if (e.type === "round") return false;
  return decideVoid(
    { member_id: e.member_id, created_at: e.created_at, task_id: e.task_id ?? null, voided_at: e.voided_at ?? null },
    { id: viewer.meId, role: viewer.isAdmin ? "admin" : "member" },
    new Date(viewer.coveredFrom),
  ).allowed;
}
