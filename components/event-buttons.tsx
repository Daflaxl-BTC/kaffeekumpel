"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CoffeeButton } from "@/components/brand/coffee-button";
import { tapEvent } from "@/app/g/[slug]/actions";
import { formatEuro } from "@/lib/utils";
import { showMoment } from "@/components/moments";

interface Props {
  slug: string;
  memberId: string;
  coffeePriceCents: number;
  currency: string;
  /** Mit Putzbörse entfällt der freie "Geputzt"-Knopf, erledigt wird dort. */
  bountyEnabled?: boolean;
  /**
   * Den großen Kaffee-Knopf zeigen (Standard true). false, wenn direkt darüber
   * schon der Knopf für den Schild-Tipp steht (TapHero), damit er nicht doppelt erscheint.
   */
  showCoffee?: boolean;
}

type TapType = "coffee" | "cleaning" | "refill";

const SUCCESS_TEXT: Record<TapType, string> = {
  coffee: "Kaffee eingetragen",
  cleaning: "Geputzt. Danke dir!",
  refill: "Aufgefüllt. Danke dir!",
};

export function EventButtons({ slug, coffeePriceCents, currency, bountyEnabled = false, showCoffee = true }: Props) {
  const [pending, startTransition] = useTransition();
  const [activeTap, setActiveTap] = useState<TapType | null>(null);
  const [justDone, setJustDone] = useState<TapType | null>(null);

  const tap = (type: TapType) => {
    if (pending) return;
    setActiveTap(type);
    // Sofortige Rückmeldung (optimistisch); bei Fehler wird sie zurückgenommen.
    setJustDone(type);
    // Der Moment startet sofort mit dem Tipp, nicht erst nach der Antwort des Servers.
    if (type === "refill") showMoment("refill");
    if (type === "cleaning") showMoment("clean");
    startTransition(async () => {
      try {
        const res = await tapEvent({ slug, type });
        if (!res.ok) {
          setJustDone(null);
          toast.error(res.message);
          return;
        }
        if (type === "coffee") toast.success(SUCCESS_TEXT[type]);
        setTimeout(() => setJustDone((prev) => (prev === type ? null : prev)), 1600);
      } catch {
        setJustDone(null);
        toast.error("Das hat nicht geklappt. Bitte tipp noch einmal.");
      } finally {
        setActiveTap(null);
      }
    });
  };

  const coffeeBusy = pending && activeTap === "coffee";
  const secondary = "min-h-[52px] w-full";

  return (
    <div>
      {showCoffee && (
        <>
          {/* Der Kaffee-Knopf: Tasse von oben, beim Tipp steigt Dampf auf. Oben Luft für den Dampf. */}
          <div className="flex justify-center pb-2 pt-14">
            <CoffeeButton
              onTap={() => tap("coffee")}
              pending={coffeeBusy}
              disabled={pending && !coffeeBusy}
              label="Kaffee"
              priceLabel={justDone === "coffee" ? "eingetragen" : formatEuro(coffeePriceCents, currency)}
              ariaLabel={`Kaffee eintragen, ${formatEuro(coffeePriceCents, currency)}`}
            />
          </div>
          <p className="mt-3 text-center text-sm text-roest" aria-live="polite">
            {justDone === "coffee" ? "Notiert. Lass ihn dir schmecken." : "Ein Tipp je Tasse."}
          </p>
        </>
      )}

      <div className={`mt-5 grid gap-2 ${bountyEnabled ? "grid-cols-2" : "grid-cols-3"}`}>
        {!bountyEnabled && (
          <Button
            variant="secondary"
            size="md"
            className={secondary}
            onClick={() => tap("cleaning")}
            disabled={pending}
            loading={activeTap === "cleaning"}
          >
            {justDone === "cleaning" ? "Danke dir" : "Geputzt"}
          </Button>
        )}
        <Button
          variant="secondary"
          size="md"
          className={secondary}
          onClick={() => tap("refill")}
          disabled={pending}
          loading={activeTap === "refill"}
        >
          {justDone === "refill" ? "Danke dir" : "Nachgefüllt"}
        </Button>
        <a
          href={`/api/qr/${slug}?format=png`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[52px] w-full items-center justify-center rounded-xl bg-hafer px-4 text-base font-semibold text-espresso shadow-[inset_0_0_0_1px_rgba(166,124,82,0.28)] transition-colors hover:bg-holz-200"
        >
          QR-Code
        </a>
      </div>
    </div>
  );
}
