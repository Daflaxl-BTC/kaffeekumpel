"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatEuro } from "@/lib/utils";
import { leaveGroup } from "./actions";

interface Props {
  slug: string;
  groupName: string;
  /** Offene Posten, die dem Austritt im Weg stehen (fertige Sätze). Leer = Austritt möglich. */
  blockers: string[];
  /** Guthaben, auf das ich mit dem Austritt verzichte (0 = keines). */
  creditCents: number;
  currency: string;
}

export function LeaveGroup({ slug, groupName, blockers, creditCents, currency }: Props) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function onConfirm() {
    startTransition(async () => {
      try {
        const res = await leaveGroup(slug);
        if (res && !res.ok) toast.error(res.message);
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

      {blockers.length > 0 ? (
        <div className="mt-4 rounded-xl bg-crema p-4">
          <p className="text-sm font-semibold text-espresso">Erst ausgleichen, dann gehen</p>
          <ul className="mt-2 grid gap-2 text-sm font-medium text-kirsche">
            {blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
          <Link
            href={`/g/${slug}/settlement`}
            className="mt-3 inline-flex min-h-[44px] items-center rounded-xl bg-hafer px-4 text-sm font-semibold text-espresso transition-colors hover:bg-holz-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kupfer"
          >
            Zur Abrechnung
          </Link>
        </div>
      ) : !open ? (
        <Button type="button" variant="secondary" className="mt-4 w-full" onClick={() => setOpen(true)}>
          Kasse verlassen und meine Daten löschen
        </Button>
      ) : (
        <div className="mt-4 rounded-xl bg-crema p-4">
          {creditCents > 0 && (
            <p className="mb-3 text-sm font-medium text-kirsche">
              Du bekommst noch {formatEuro(creditCents, currency)}. Gehst du jetzt, kann dir das niemand mehr
              überweisen.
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
