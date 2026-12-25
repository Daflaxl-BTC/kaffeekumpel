"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { saveSettingsAction } from "@/app/g/[slug]/actions";

interface Props {
  slug: string;
  officeMode: boolean;
  openJoin: boolean;
}

/** Büro-Modus (nur Verwaltung): Niemand sieht, wann oder wie viel andere trinken. */
export function OfficeSettings({ slug, officeMode, openJoin }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const set = (value: boolean) => {
    if (pending) return;
    startTransition(async () => {
      const res = await saveSettingsAction({ slug, settings: { office_mode: value } });
      if (res.ok) {
        toast.success(value ? "Büro-Modus eingeschaltet." : "Büro-Modus ausgeschaltet.");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  return (
    <section className="rounded-3xl bg-papier p-5 shadow-warm" aria-labelledby="office-title">
      <h2 id="office-title" className="font-display text-xl font-semibold text-espresso">
        Büro-Modus
      </h2>
      <p className="mt-1 text-sm text-roest">
        Für Kassen im Betrieb. Eine Kaffeekasse soll nicht nebenbei festhalten, wer wann Pause macht.
      </p>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-espresso">
        <li>Kaffees anderer erscheinen weder im Verlauf noch in einer Live-Anzeige.</li>
        <li>Die Kaffeerunde bleibt: Wer die anderen ruft, erscheint sofort bei allen, mit Name und Uhrzeit.</li>
        <li>Einkäufe und Putzdienste anderer stehen nur mit Datum da, ohne Uhrzeit.</li>
        <li>Die Stände anderer sieht nur die Verwaltung, sie braucht sie für die Abrechnung.</li>
        <li>Keine Rangliste, und der Rückblick zeigt nur Summen und die eigene Karte.</li>
        <li>Kein Sprachmodell: Es gehen auch keine Summen an einen KI-Anbieter.</li>
      </ul>
      <p className="mt-3 text-sm font-medium text-espresso">Status: {officeMode ? "eingeschaltet" : "ausgeschaltet"}</p>
      {officeMode ? (
        <Button type="button" variant="secondary" size="md" className="mt-3" loading={pending} onClick={() => set(false)}>
          Büro-Modus ausschalten
        </Button>
      ) : (
        <Button type="button" size="md" className="mt-3" loading={pending} onClick={() => set(true)}>
          Büro-Modus einschalten
        </Button>
      )}
      <p className="mt-2 text-xs text-roest">
        {officeMode
          ? "Beim Ausschalten werden auch die bisherigen Kaffees des laufenden Verlaufs wieder für alle sichtbar. Die Änderung steht im Protokoll."
          : openJoin
            ? "Beim Einschalten verlangt der Wiedereinstieg ab sofort einen Code, sonst könnte sich jede Person als jede andere anmelden. Die Änderung steht im Protokoll."
            : "Die Änderung steht im Protokoll, das alle Mitglieder lesen können."}{" "}
        <Link href={`/g/${slug}/protokoll`} className="kk-link">
          Protokoll ansehen
        </Link>
      </p>
    </section>
  );
}
