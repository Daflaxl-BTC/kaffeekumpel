"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { tapEvent } from "@/app/g/[slug]/actions";
import { formatEuro } from "@/lib/utils";
import { CoffeeButton } from "@/components/brand/coffee-button";

interface Props {
  slug: string;
  coffeePriceCents: number;
  currency: string;
}

/**
 * Einstieg über das Schild (/n/<code> → ?tap=1): ein großer Knopf, ein Tipp,
 * Kaffee eingetragen.
 */
export function TapHero({ slug, coffeePriceCents, currency }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState(false);

  const tap = () => {
    if (pending || done) return;
    setDone(true); // sofortige Rückmeldung, bei Fehler zurücknehmen
    startTransition(async () => {
      try {
        const res = await tapEvent({ slug, type: "coffee" });
        if (!res.ok) {
          setDone(false);
          toast.error(res.message);
          return;
        }
        toast.success("Kaffee eingetragen. Lass ihn dir schmecken.");
        router.replace(`/g/${slug}`, { scroll: false });
      } catch {
        setDone(false);
        toast.error("Das hat nicht geklappt. Bitte tipp noch einmal.");
      }
    });
  };

  return (
    <section aria-label="Kaffee eintragen" className="rounded-4xl bg-papier px-5 pb-6 pt-5 text-center shadow-warm">
      <p className="font-display text-xl font-semibold text-espresso">Willkommen an der Maschine</p>
      <p className="mt-1 text-sm text-roest">{done ? "Eingetragen. Lass ihn dir schmecken." : "Ein Tipp, und dein Kaffee ist eingetragen."}</p>
      <div className="flex justify-center pt-14">
        <CoffeeButton
          onTap={tap}
          pending={pending}
          disabled={done && !pending}
          label={done ? "Notiert" : "Kaffee"}
          priceLabel={formatEuro(coffeePriceCents, currency)}
          ariaLabel={`Kaffee eintragen, ${formatEuro(coffeePriceCents, currency)}`}
        />
      </div>
    </section>
  );
}
