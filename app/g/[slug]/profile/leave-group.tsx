"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatEuro } from "@/lib/utils";
import { leaveGroup } from "./actions";

interface Props {
  slug: string;
  groupName: string;
  balanceCents: number;
  /** Kassengeld, das ich verwahre (0 = keines). */
  kasseHeldCents: number;
  currency: string;
}

export function LeaveGroup({ slug, groupName, balanceCents, kasseHeldCents, currency }: Props) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function onConfirm() {
    startTransition(async () => {
      try {
        await leaveGroup(slug);
      } catch (err) {
        // redirect() aus der Server-Action meldet sich als Fehler; den nicht anzeigen.
        if (err && typeof err === "object" && "digest" in err && String(err.digest).startsWith("NEXT_REDIRECT")) throw err;
        toast.error(err instanceof Error ? err.message : "Das hat nicht geklappt.");
      }
    });
  }

  return (
    <section className="mt-8 rounded-2xl bg-papier p-6 shadow-warm-sm" aria-labelledby="leave-heading">
      <h2 id="leave-heading" className="font-display text-xl font-semibold text-espresso">
        Kasse verlassen
      </h2>
      <p className="mt-2 text-sm text-roest">
        Du verlässt {groupName}. Dein Name, deine E-Mail und dein PayPal-Name werden gelöscht. Deine Buchungen
        bleiben ohne Namen in der Kasse, damit die Abrechnung der anderen stimmt.
      </p>

      {!open ? (
        <Button type="button" variant="secondary" className="mt-4 w-full" onClick={() => setOpen(true)}>
          Kasse verlassen und meine Daten löschen
        </Button>
      ) : (
        <div className="mt-4 rounded-xl bg-crema p-4">
          {kasseHeldCents > 0 && (
            <p className="mb-3 text-sm font-medium text-kirsche">
              Du verwahrst {formatEuro(kasseHeldCents, currency)} aus der Kasse. Gib das Geld vorher an jemanden weiter,
              der bleibt.
            </p>
          )}
          {balanceCents !== 0 && (
            <p className="mb-3 text-sm font-medium text-kirsche">
              {balanceCents < 0
                ? `Du hast noch ${formatEuro(-balanceCents, currency)} offen. Gehst du jetzt, bleibt der Betrag ohne deinen Namen in der Abrechnung stehen.`
                : `Du bekommst noch ${formatEuro(balanceCents, currency)}. Gehst du jetzt, kann dir das niemand mehr überweisen.`}
            </p>
          )}
          <p className="text-sm text-espresso">Das lässt sich nicht rückgängig machen. Wirklich verlassen?</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
              Abbrechen
            </Button>
            <Button type="button" variant="danger" loading={pending} onClick={onConfirm}>
              Ja, verlassen
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
