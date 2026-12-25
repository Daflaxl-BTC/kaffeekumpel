"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { signOutOtherDevicesAction } from "@/app/g/[slug]/actions";

const linkButton =
  "inline-flex min-h-[44px] items-center rounded-xl bg-hafer px-4 text-sm font-semibold text-espresso shadow-[inset_0_0_0_1px_rgba(166,124,82,0.28)] transition-colors hover:bg-holz-200";

/** Mein Bereich: andere Geräte abmelden, eigene Daten mitnehmen, Protokoll lesen. */
export function DevicesAndData({ slug }: { slug: string }) {
  const [asking, setAsking] = useState(false);
  const [pending, startTransition] = useTransition();

  const signOut = () => {
    startTransition(async () => {
      const res = await signOutOtherDevicesAction({ slug });
      if (res.ok) {
        toast.success("Alle anderen Geräte sind abgemeldet. Hier bleibst du angemeldet.");
        setAsking(false);
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <section className="mt-8 rounded-2xl bg-papier p-6 shadow-warm-sm" aria-labelledby="devices-heading">
      <h2 id="devices-heading" className="font-display text-xl font-semibold text-espresso">
        Geräte und Daten
      </h2>
      <p className="mt-2 text-sm text-roest">
        Handy verloren oder am fremden Rechner angemeldet? Melde alle anderen Geräte ab. Dort braucht es danach
        wieder einen Code, auch in der App.
      </p>
      {asking ? (
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Andere Geräte abmelden bestätigen">
          <Button type="button" size="sm" variant="danger" loading={pending} onClick={signOut}>
            Jetzt abmelden
          </Button>
          <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setAsking(false)}>
            Abbrechen
          </Button>
        </div>
      ) : (
        <Button type="button" size="sm" variant="secondary" className="mt-3" onClick={() => setAsking(true)}>
          Andere Geräte abmelden
        </Button>
      )}

      <p className="mt-6 text-sm text-roest">
        Deine Angaben, Buchungen und Überweisungen aus dieser Kasse gibt es als Datei zum Mitnehmen. Im Protokoll
        steht, was die Verwaltung geändert hat.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <a href={`/api/v1/groups/${slug}/me/export`} className={linkButton}>
          Meine Daten herunterladen
        </a>
        <Link href={`/g/${slug}/protokoll`} className={linkButton}>
          Protokoll ansehen
        </Link>
      </div>
    </section>
  );
}
