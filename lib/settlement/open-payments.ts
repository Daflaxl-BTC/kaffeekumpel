/**
 * Offene Zahlungen aus Sicht eines Mitglieds.
 *
 * Die Abrechnung rechnet Überweisungen für die ganze Kasse aus. Für die
 * Ansicht "wer zahlt wem" braucht jedes Mitglied zwei Dinge:
 *   1. die Überweisungen, an denen ein bestimmtes Mitglied beteiligt ist,
 *   2. einen PayPal-Link genau dort, wo es selbst zahlen muss.
 *
 * Datenschutz: PayPal-Namen anderer Mitglieder verlassen den Server nur als
 * fertiger Link in Überweisungen, die der Betrachter selbst bezahlen soll.
 * So bleibt es bei der Regel aus dem Snapshot (#31): PayPal-Namen stehen nie
 * in einer Mitgliederliste, die an den Browser geht.
 */

import type { Transfer } from "./calculate";
import { buildPaypalMeLink, isValidPaypalHandle } from "./paypal";

export type PaypalCurrency = "EUR" | "CHF" | "USD" | "GBP";

export interface OpenPayment extends Transfer {
  /** paypal.me-Link, nur wenn der Betrachter zahlt und der Empfänger einen gültigen PayPal-Namen hat. */
  paypal_url: string | null;
  /** Betrachter zahlt, aber der Empfänger hat keinen gültigen PayPal-Namen hinterlegt. */
  recipient_without_paypal: boolean;
}

/**
 * Baut einen paypal.me-Link oder gibt null zurück, statt zu werfen.
 * Alte oder von Hand eingetragene PayPal-Namen dürfen die Seite nicht abstürzen lassen.
 */
export function safePaypalLink(
  handle: string | null | undefined,
  amountCents: number,
  currency: PaypalCurrency,
): string | null {
  if (!handle || !isValidPaypalHandle(handle)) return null;
  if (!Number.isInteger(amountCents) || amountCents <= 0) return null;
  return buildPaypalMeLink({ handle, amount_cents: amountCents, currency });
}

/**
 * Reichert die Überweisungen für einen Betrachter an: PayPal-Link nur dort,
 * wo der Betrachter der Zahlende ist. Reihenfolge bleibt erhalten,
 * Überweisungen ohne Betrag fallen weg.
 */
export function preparePaymentsForViewer(
  transfers: Transfer[],
  viewerId: string,
  paypalHandleById: ReadonlyMap<string, string | null>,
  currency: PaypalCurrency,
): OpenPayment[] {
  return transfers
    .filter((t) => t.amount_cents > 0)
    .map((t) => {
      const viewerPays = t.from_member_id === viewerId;
      const url = viewerPays
        ? safePaypalLink(paypalHandleById.get(t.to_member_id), t.amount_cents, currency)
        : null;
      return {
        from_member_id: t.from_member_id,
        to_member_id: t.to_member_id,
        amount_cents: t.amount_cents,
        paypal_url: url,
        recipient_without_paypal: viewerPays && url === null,
      };
    });
}

/**
 * Überweisungen, an denen `memberId` beteiligt ist: erst die, die das
 * Mitglied bekommt, dann die, die es zahlt; jeweils größter Betrag zuerst.
 */
export function paymentsInvolving<T extends Transfer>(payments: T[], memberId: string): T[] {
  return payments
    .filter(
      (p) =>
        p.amount_cents > 0 &&
        (p.from_member_id === memberId || p.to_member_id === memberId),
    )
    .sort((a, b) => {
      const aIncoming = a.to_member_id === memberId ? 0 : 1;
      const bIncoming = b.to_member_id === memberId ? 0 : 1;
      if (aIncoming !== bIncoming) return aIncoming - bIncoming;
      return b.amount_cents - a.amount_cents;
    });
}

/** Klartext für eine Überweisung aus Sicht des Betrachters. */
export function paymentLabel(
  payment: Transfer,
  viewerId: string,
  nameOf: (memberId: string) => string,
): string {
  const fromIsViewer = payment.from_member_id === viewerId;
  const toIsViewer = payment.to_member_id === viewerId;
  if (fromIsViewer) return `Du zahlst an ${nameOf(payment.to_member_id)}`;
  if (toIsViewer) return `${nameOf(payment.from_member_id)} zahlt dir`;
  return `${nameOf(payment.from_member_id)} zahlt an ${nameOf(payment.to_member_id)}`;
}
