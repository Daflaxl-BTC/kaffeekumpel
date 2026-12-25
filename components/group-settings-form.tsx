"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { saveSettingsAction } from "@/app/g/[slug]/actions";
import { PRICE_DEFAULTS, formatMillicents, suggestCoffeePriceCents } from "@/lib/pricing";
import { centsToEuroInput, parseEuroToCents, parsePositiveInt } from "@/lib/format";
import { formatEuro } from "@/lib/utils";
import type { GroupBlock } from "@/lib/api/types";
import type { SettingsInput } from "@/lib/api/settings";

interface Props {
  group: GroupBlock;
}

const inputClass =
  "mt-1 w-full min-h-[44px] rounded-xl border border-holz-400 bg-papier px-3 py-2 text-base text-espresso focus:outline-none focus:ring-2 focus:ring-kupfer";
const labelClass = "block text-sm font-medium text-espresso";
const hintClass = "mt-1 text-xs text-roest";
const cardClass = "rounded-3xl bg-papier p-5 shadow-warm";

/** Einstellungen der Kasse (nur Admin): Putzbörse, Tassenpreis mit Kostenrechner, Maschinenmodell. */
export function GroupSettingsForm({ group }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [price, setPrice] = useState(centsToEuroInput(group.coffee_price_cents));
  const [machinePrice, setMachinePrice] = useState(
    group.machine_price_cents === null ? "" : centsToEuroInput(group.machine_price_cents),
  );
  const [lifetime, setLifetime] = useState(String(group.machine_lifetime_cups ?? PRICE_DEFAULTS.machine_lifetime_cups));
  const [beansPrice, setBeansPrice] = useState(
    group.beans_price_cents_per_kg === null ? "" : centsToEuroInput(group.beans_price_cents_per_kg),
  );
  const [grams, setGrams] = useState(String(group.grams_per_cup ?? PRICE_DEFAULTS.grams_per_cup));
  const [extras, setExtras] = useState(String(group.extras_cents_per_cup ?? PRICE_DEFAULTS.extras_cents_per_cup));
  const [model, setModel] = useState(group.machine_model ?? "");

  const save = (settings: SettingsInput, successText: string) => {
    if (pending) return;
    startTransition(async () => {
      const res = await saveSettingsAction({ slug: group.slug, settings });
      if (res.ok) {
        toast.success(successText);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  };

  // Kostenrechner: alles in Cents und ganzen Gramm, gerechnet wird ohne Gleitkomma.
  const calc = useMemo(() => {
    const machine_price_cents = parseEuroToCents(machinePrice);
    const machine_lifetime_cups = parsePositiveInt(lifetime);
    const beans_price_cents_per_kg = parseEuroToCents(beansPrice);
    const grams_per_cup = parsePositiveInt(grams);
    const extras_cents_per_cup = /^\d{1,4}$/.test(extras.trim()) ? Number.parseInt(extras.trim(), 10) : null;
    if (
      machine_price_cents === null ||
      machine_lifetime_cups === null ||
      machine_lifetime_cups < 1 ||
      machine_lifetime_cups > 1_000_000 ||
      machine_price_cents > 5_000_000 ||
      beans_price_cents_per_kg === null ||
      beans_price_cents_per_kg > 100_000 ||
      grams_per_cup === null ||
      grams_per_cup < 1 ||
      grams_per_cup > 50 ||
      extras_cents_per_cup === null ||
      extras_cents_per_cup > 1_000
    ) {
      return null;
    }
    const input = {
      machine_price_cents,
      machine_lifetime_cups,
      beans_price_cents_per_kg,
      grams_per_cup,
      extras_cents_per_cup,
    };
    return { input, suggestion: suggestCoffeePriceCents(input) };
  }, [machinePrice, lifetime, beansPrice, grams, extras]);

  const savePrice = () => {
    const cents = parseEuroToCents(price);
    if (cents === null || cents > 10_000) {
      toast.error("Bitte einen Preis wie 0,40 eingeben.");
      return;
    }
    save({ coffee_price_cents: cents }, "Tassenpreis gespeichert.");
  };

  return (
    <div className="grid gap-5">
      <section className={cardClass} aria-labelledby="settings-bounty">
        <h2 id="settings-bounty" className="font-display text-xl font-semibold text-espresso">
          Putzbörse
        </h2>
        <p className="mt-1 text-sm text-roest">
          Aufgaben an der Maschine bekommen ein Dankeschön in Freitassen, das mit der Wartezeit steigt. Wartet eine
          Aufgabe zu lange, wird sie der Person zugeteilt, die zuletzt am wenigsten erledigt hat. Das Dankeschön
          bezahlt die Kasse.
        </p>
        <p className="mt-3 text-sm font-medium text-espresso">
          Status: {group.bounty_enabled ? "eingeschaltet" : "ausgeschaltet"}
        </p>
        {group.bounty_enabled ? (
          <Button
            type="button"
            variant="secondary"
            size="md"
            className="mt-3 min-h-[44px]"
            loading={pending}
            onClick={() => save({ bounty_enabled: false }, "Putzbörse ausgeschaltet. Es gilt wieder die Reihenfolge.")}
          >
            Putzbörse ausschalten
          </Button>
        ) : (
          <>
            <Button
              type="button"
              size="md"
              className="mt-3 min-h-[44px]"
              loading={pending}
              onClick={() => save({ bounty_enabled: true }, "Putzbörse eingeschaltet. Die Standardaufgaben sind angelegt.")}
            >
              Putzbörse einschalten
            </Button>
            <p className={hintClass}>
              Beim Einschalten legen wir drei Aufgaben an: Tresterbehälter leeren, Brühgruppe und Milchsystem
              reinigen, Entkalken.
            </p>
          </>
        )}
      </section>

      <section className={cardClass} aria-labelledby="settings-price">
        <h2 id="settings-price" className="font-display text-xl font-semibold text-espresso">
          Tassenpreis
        </h2>
        <label htmlFor="coffee-price" className={`${labelClass} mt-3`}>
          Preis je Tasse in Euro
        </label>
        <input
          id="coffee-price"
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className={inputClass}
        />
        <p className={hintClass}>Gilt ab dem nächsten Kaffee. Schon eingetragene behalten ihren Preis.</p>
        <Button type="button" size="md" className="mt-3 min-h-[44px]" loading={pending} onClick={savePrice}>
          Preis speichern
        </Button>
      </section>

      <section className={cardClass} aria-labelledby="settings-calc">
        <h2 id="settings-calc" className="font-display text-xl font-semibold text-espresso">
          Kostenrechner
        </h2>
        <p className="mt-1 text-sm text-roest">
          Was kostet eine Tasse wirklich? Trag eure Zahlen ein, wir schlagen einen kostendeckenden Preis vor.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="machine-price" className={labelClass}>
              Maschinenpreis in Euro
            </label>
            <input
              id="machine-price"
              inputMode="decimal"
              placeholder="399,00"
              value={machinePrice}
              onChange={(e) => setMachinePrice(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="machine-lifetime" className={labelClass}>
              Erwartete Lebensdauer in Tassen
            </label>
            <input
              id="machine-lifetime"
              inputMode="numeric"
              value={lifetime}
              onChange={(e) => setLifetime(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="beans-price" className={labelClass}>
              Bohnenpreis je Kilo in Euro
            </label>
            <input
              id="beans-price"
              inputMode="decimal"
              placeholder="18,00"
              value={beansPrice}
              onChange={(e) => setBeansPrice(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="grams" className={labelClass}>
              Gramm Bohnen je Tasse
            </label>
            <input
              id="grams"
              inputMode="numeric"
              value={grams}
              onChange={(e) => setGrams(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="extras" className={labelClass}>
              Milch und Pflege je Tasse in Cent
            </label>
            <input
              id="extras"
              inputMode="numeric"
              value={extras}
              onChange={(e) => setExtras(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <div className="mt-4 rounded-xl bg-crema p-4" aria-live="polite">
          {calc ? (
            <>
              <p className="text-sm text-roest">Kostendeckender Preis je Tasse</p>
              <p className="font-display text-3xl font-semibold tabular-nums text-espresso">
                {formatEuro(calc.suggestion.suggested_cents, group.currency)}
              </p>
              <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm text-roest">
                <dt>Maschine</dt>
                <dd className="tabular-nums">{formatMillicents(calc.suggestion.breakdown.machine_millicents)}</dd>
                <dt>Bohnen</dt>
                <dd className="tabular-nums">{formatMillicents(calc.suggestion.breakdown.beans_millicents)}</dd>
                <dt>Milch und Pflege</dt>
                <dd className="tabular-nums">{formatMillicents(calc.suggestion.breakdown.extras_millicents)}</dd>
                <dt className="font-medium text-espresso">Kosten je Tasse</dt>
                <dd className="font-medium tabular-nums text-espresso">
                  {formatMillicents(calc.suggestion.cost_millicents)}
                </dd>
              </dl>
              <p className={hintClass}>Auf ganze 5 Cent aufgerundet.</p>
            </>
          ) : (
            <p className="text-sm text-roest">
              Füll Maschinenpreis und Bohnenpreis aus, dann erscheint hier der Vorschlag.
            </p>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            type="button"
            size="md"
            className="min-h-[44px]"
            disabled={!calc}
            loading={pending}
            onClick={() => {
              if (!calc) return;
              setPrice(centsToEuroInput(calc.suggestion.suggested_cents));
              save(
                { ...calc.input, coffee_price_cents: calc.suggestion.suggested_cents },
                `Vorschlag übernommen: ${formatEuro(calc.suggestion.suggested_cents, group.currency)} je Tasse.`,
              );
            }}
          >
            Vorschlag übernehmen
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="md"
            className="min-h-[44px]"
            disabled={!calc || pending}
            onClick={() => calc && save(calc.input, "Werte gespeichert.")}
          >
            Nur Werte speichern
          </Button>
        </div>
      </section>

      <section className={cardClass} aria-labelledby="settings-machine">
        <h2 id="settings-machine" className="font-display text-xl font-semibold text-espresso">
          Maschine
        </h2>
        <label htmlFor="machine-model" className={`${labelClass} mt-3`}>
          Modell
        </label>
        <input
          id="machine-model"
          maxLength={80}
          placeholder="z. B. DeLonghi Magnifica S"
          value={model}
          onChange={(e) => setModel(e.target.value)}
          className={inputClass}
        />
        <p className={hintClass}>Hilft euch beim Nachbestellen von passendem Zubehör.</p>
        <Button
          type="button"
          size="md"
          className="mt-3 min-h-[44px]"
          loading={pending}
          onClick={() => save({ machine_model: model.trim() === "" ? null : model.trim() }, "Modell gespeichert.")}
        >
          Modell speichern
        </Button>
      </section>
    </div>
  );
}
