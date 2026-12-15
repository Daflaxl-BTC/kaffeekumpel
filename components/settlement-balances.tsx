"use client";

import { useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { buttonClasses } from "@/components/ui/button";
import { formatEuro } from "@/lib/utils";
import {
  paymentLabel,
  paymentsInvolving,
  type OpenPayment,
} from "@/lib/settlement/open-payments";

/**
 * Stand aller Mitglieder in der Abrechnung. Jede Zeile lässt sich antippen und
 * zeigt in einem Sheet, wer diesem Mitglied etwas zahlt oder wem es zahlt.
 * Zahlt der Betrachter selbst, steht dort der PayPal-Knopf mit fertigem Betrag.
 *
 * Bekommt vom Server nur Namen und vorbereitete Zahlungen, keine PayPal-Namen.
 */

export interface SettlementBalanceRow {
  member_id: string;
  name: string;
  balance_cents: number;
}

interface Props {
  rows: SettlementBalanceRow[];
  payments: OpenPayment[];
  viewerId: string;
  currency: string;
}

function balanceText(cents: number, currency: string): string {
  if (cents === 0) return "± 0,00 €";
  return cents > 0
    ? `+ ${formatEuro(cents, currency)}`
    : `− ${formatEuro(-cents, currency)}`;
}

function balanceDescription(cents: number, currency: string, isViewer: boolean): string {
  if (cents === 0) return isViewer ? "Du bist ausgeglichen." : "Ausgeglichen.";
  if (cents > 0) return `Guthaben ${formatEuro(cents, currency)}`;
  return `Offen ${formatEuro(-cents, currency)}`;
}

export function SettlementBalances({ rows, payments, viewerId, currency }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const nameById = new Map(rows.map((r) => [r.member_id, r.name]));
  const nameOf = (id: string) => nameById.get(id) ?? "Ehemaliges Mitglied";

  const selected = rows.find((r) => r.member_id === selectedId) ?? null;
  const selectedIsViewer = selected?.member_id === viewerId;
  const involved = selected ? paymentsInvolving(payments, selected.member_id) : [];

  return (
    <>
      <ul className="grid gap-2">
        {rows.map((r) => {
          const isViewer = r.member_id === viewerId;
          const positive = r.balance_cents > 0;
          const zero = r.balance_cents === 0;
          return (
            <li key={r.member_id}>
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setSelectedId(r.member_id)}
                className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl bg-papier p-3 text-left transition-colors hover:bg-hafer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-roest"
              >
                <span className="min-w-0 font-medium text-espresso [overflow-wrap:anywhere]">
                  {r.name}
                  {isViewer && <span className="font-normal text-roest"> (du)</span>}
                  <span className="sr-only">, Zahlungen anzeigen</span>
                </span>
                <span
                  className={`shrink-0 tabular-nums ${
                    zero
                      ? "text-roest"
                      : positive
                        ? "font-semibold text-[#35502F]"
                        : "font-semibold text-kirsche"
                  }`}
                >
                  {balanceText(r.balance_cents, currency)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {selected && (
        <Sheet
          open
          onClose={() => setSelectedId(null)}
          title={selectedIsViewer ? "Deine Zahlungen" : selected.name}
          description={balanceDescription(selected.balance_cents, currency, selectedIsViewer)}
        >
          {involved.length === 0 ? (
            <p className="py-4 text-center text-sm text-roest">Keine offenen Zahlungen.</p>
          ) : (
            <ul className="grid gap-2">
              {involved.map((p, i) => (
                <li
                  key={`${p.from_member_id}-${p.to_member_id}-${i}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-hafer p-3"
                >
                  <div className="min-w-0 text-sm">
                    <div className="font-medium text-espresso [overflow-wrap:anywhere]">
                      {paymentLabel(p, viewerId, nameOf)}
                    </div>
                    <div className="tabular-nums text-roest">
                      {formatEuro(p.amount_cents, currency)}
                    </div>
                  </div>
                  {p.paypal_url ? (
                    <a
                      href={p.paypal_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonClasses({ size: "sm", className: "shrink-0" })}
                    >
                      Per PayPal zahlen
                    </a>
                  ) : p.recipient_without_paypal ? (
                    <span className="max-w-[160px] text-right text-xs text-roest">
                      {nameOf(p.to_member_id)} hat noch keinen PayPal-Namen hinterlegt
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Sheet>
      )}
    </>
  );
}
