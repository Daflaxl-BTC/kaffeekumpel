"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button, buttonClasses } from "@/components/ui/button";
import { formatEuro } from "@/lib/utils";
import type { OpenDebt } from "@/lib/api/types";
import { markDebtAsPaid } from "./actions";

interface Props {
  slug: string;
  meId: string;
  currency: string;
  debts: OpenDebt[];
}

/** Offene Überweisungen aus abgeschlossenen Abrechnungen: bezahlen und abhaken. */
export function OpenDebts({ slug, meId, currency, debts }: Props) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function settle(debtId: string, done: string) {
    setPendingId(debtId);
    startTransition(async () => {
      try {
        const res = await markDebtAsPaid({ slug, debtId });
        if (res.ok) toast.success(done);
        else toast.error(res.message);
      } catch {
        toast.error("Das hat nicht geklappt. Bitte versuch es noch einmal.");
      } finally {
        setPendingId(null);
      }
    });
  }

  return (
    <ul className="grid gap-2">
      {debts.map((d) => {
        const iPay = d.from_member_id === meId;
        const iReceive = d.to_member_id === meId;
        const busy = pendingId === d.id;
        return (
          <li key={d.id} className="rounded-xl bg-papier p-3">
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm">
                <span className="block font-medium text-espresso">
                  {iPay ? `Du an ${d.to_name}` : iReceive ? `${d.from_name} an dich` : `${d.from_name} an ${d.to_name}`}
                </span>
                <span className="text-roest">{formatEuro(d.amount_cents, currency)}</span>
              </p>
              {!iPay && !iReceive && <span className="text-xs text-roest">offen</span>}
            </div>

            {iPay && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {d.paypal_url ? (
                  <a
                    href={d.paypal_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonClasses({ variant: "primary", size: "md", className: "w-full" })}
                  >
                    Per PayPal zahlen
                  </a>
                ) : (
                  <p className="text-xs leading-relaxed text-roest">
                    {d.to_name} hat noch keinen PayPal-Namen hinterlegt. Zahl auf anderem Weg und hak es dann ab.
                  </p>
                )}
                <Button type="button" variant="secondary" loading={busy} onClick={() => settle(d.id, "Als bezahlt markiert")}>
                  Habe ich bezahlt
                </Button>
              </div>
            )}

            {iReceive && (
              <div className="mt-3">
                <Button type="button" variant="secondary" loading={busy} onClick={() => settle(d.id, "Als erhalten markiert")}>
                  Habe ich erhalten
                </Button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
