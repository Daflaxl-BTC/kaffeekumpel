"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { tapEvent } from "@/app/g/[slug]/actions";
import { formatEuro } from "@/lib/utils";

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
        await tapEvent({ slug, type: "coffee" });
        toast.success("Kaffee eingetragen. Lass ihn dir schmecken.");
        router.replace(`/g/${slug}`, { scroll: false });
      } catch {
        setDone(false);
        toast.error("Das hat nicht geklappt. Bitte tipp noch einmal.");
      }
    });
  };

  return (
    <section aria-label="Kaffee eintragen" className="rounded-3xl bg-papier p-5 shadow-sm">
      <p className="text-sm text-roest">Willkommen an der Maschine.</p>
      <button
        type="button"
        onClick={tap}
        disabled={pending || done}
        aria-busy={pending || undefined}
        className="mt-3 flex min-h-[112px] w-full flex-col items-center justify-center gap-1 rounded-2xl bg-kupfer px-6 py-6 text-papier transition-transform active:scale-[0.98] disabled:opacity-80 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-espresso"
      >
        <span className="font-display text-3xl font-semibold">{done ? "Eingetragen" : "Kaffee eintragen"}</span>
        <span className="rounded-full bg-papier px-3 py-0.5 text-sm font-semibold text-espresso">
          {formatEuro(coffeePriceCents, currency)}
        </span>
      </button>
    </section>
  );
}
