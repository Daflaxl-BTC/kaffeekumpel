"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Steam } from "@/components/brand/steam";
import { WoodStand } from "@/components/brand/wood-stand";
import { createGroupAction, warmUp } from "./actions";
import {
  INITIAL_CREATE_GROUP_STATE,
  PRICE_PRESETS_CENTS,
  centsToDecimalString,
  centsToEuroLabel,
  parsePriceToCents,
} from "./state";

/**
 * Formular "Kasse anlegen".
 *
 * Rückmeldung sofort: Der Knopf und die Vorschau wechseln im selben Moment in
 * den Arbeitszustand, in dem getippt wird (useActionState liefert pending
 * synchron), über dem Aufsteller steigt Dampf auf. Nach der Antwort wechselt
 * der Browser zur Kasse; bis sie geladen ist, bleibt der Zustand sichtbar.
 */
export function NewGroupForm() {
  const router = useRouter();
  const [state, formAction, pending] = React.useActionState(createGroupAction, INITIAL_CREATE_GROUP_STATE);
  const [navigating, startNavigation] = React.useTransition();
  const [enhanced, setEnhanced] = React.useState(false);
  const [groupName, setGroupName] = React.useState("");
  const [myName, setMyName] = React.useState("");
  const [preset, setPreset] = React.useState<number>(PRICE_PRESETS_CENTS[0]);
  const [custom, setCustom] = React.useState("");
  const [slow, setSlow] = React.useState(false);
  const warmed = React.useRef(false);

  React.useEffect(() => setEnhanced(true), []);

  const created = state.status === "created" && Boolean(state.slug);
  const busy = pending || navigating || created;

  // Nach dem Anlegen: zur Kasse wechseln. Die Kassenansicht zeigt sofort ihr Lade-Gerüst.
  React.useEffect(() => {
    if (state.status === "created" && state.slug) {
      const target = `/g/${state.slug}?welcome=1`;
      startNavigation(() => router.push(target));
    }
  }, [state, router]);

  // Dauert es ungewöhnlich lange, sagen wir das, statt zu schweigen.
  React.useEffect(() => {
    if (!pending) {
      setSlow(false);
      return;
    }
    const t = setTimeout(() => setSlow(true), 5000);
    return () => clearTimeout(t);
  }, [pending]);

  const warm = () => {
    if (warmed.current) return;
    warmed.current = true;
    void warmUp().catch(() => undefined);
  };

  const customCents = custom.trim() ? parsePriceToCents(custom) : null;
  const customInvalid = custom.trim() !== "" && customCents == null;
  const priceCents = custom.trim() ? customCents : preset;
  const errors = state.status === "error" ? state.fieldErrors ?? {} : {};

  const statusLine = created
    ? "Eure Kasse steht. Wir bringen dich hin."
    : slow
      ? "Das dauert gerade länger als sonst. Wir bleiben dran."
      : pending
        ? "Wir stellen eure Kasse auf."
        : null;

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] lg:gap-14">
      <form action={formAction} onFocusCapture={warm} className="order-2 rounded-4xl bg-papier p-6 shadow-warm sm:p-9 lg:order-1">
        <input type="hidden" name="enhanced" value={enhanced ? "1" : "0"} />
        <fieldset disabled={created} className="space-y-7 disabled:opacity-70">
          <Field label="Wie heißt eure Kasse?" htmlFor="groupName" error={errors.groupName} hint="Zum Beispiel der Raum, das Team oder die WG.">
            <Input
              id="groupName"
              name="groupName"
              required
              maxLength={80}
              autoComplete="off"
              enterKeyHint="next"
              placeholder="Büro 2. OG"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              readOnly={pending}
              invalid={Boolean(errors.groupName)}
              aria-describedby={errors.groupName ? "groupName-error" : "groupName-hint"}
            />
          </Field>

          <Field label="Und wie heißt du?" htmlFor="myName" error={errors.myName} hint="So sehen dich die anderen. Du verwaltest die Kasse.">
            <Input
              id="myName"
              name="myName"
              required
              maxLength={50}
              autoComplete="given-name"
              enterKeyHint="next"
              placeholder="Dein Vorname"
              value={myName}
              onChange={(e) => setMyName(e.target.value)}
              readOnly={pending}
              invalid={Boolean(errors.myName)}
              aria-describedby={errors.myName ? "myName-error" : "myName-hint"}
            />
          </Field>

          <div className="space-y-2">
            <p id="price-label" className="text-[0.9375rem] font-semibold text-espresso">
              Was kostet eine Tasse?
            </p>
            <div role="radiogroup" aria-labelledby="price-label" className="grid grid-cols-3 gap-2">
              {PRICE_PRESETS_CENTS.map((cents) => {
                const checked = !custom.trim() && preset === cents;
                return (
                  <label
                    key={cents}
                    className={cn(
                      "relative flex min-h-[52px] cursor-pointer items-center justify-center rounded-2xl text-[1.0625rem] font-semibold kk-tabular transition-colors duration-150",
                      "has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-[3px] has-[:focus-visible]:outline-kupfer",
                      checked
                        ? "bg-espresso text-crema"
                        : "bg-crema text-espresso shadow-[inset_0_0_0_1px_rgba(166,124,82,0.3)] hover:bg-hafer",
                    )}
                  >
                    <input
                      type="radio"
                      name="coffeePrice"
                      value={centsToDecimalString(cents)}
                      checked={preset === cents}
                      onChange={() => {
                        setPreset(cents);
                        setCustom("");
                      }}
                      className="sr-only"
                    />
                    {centsToEuroLabel(cents)}
                  </label>
                );
              })}
            </div>
            <div className="flex items-center gap-3 pt-1">
              <label htmlFor="coffeePriceCustom" className="shrink-0 text-[0.9375rem] text-roest">
                Anderer Betrag
              </label>
              <div className="relative w-36">
                <Input
                  id="coffeePriceCustom"
                  name="coffeePriceCustom"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0,35"
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  readOnly={pending}
                  invalid={customInvalid || Boolean(errors.coffeePrice)}
                  aria-describedby="price-hint"
                  className="min-h-[48px] pr-9 kk-tabular"
                />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-roest" aria-hidden="true">
                  €
                </span>
              </div>
            </div>
            <p id="price-hint" className={cn("text-sm leading-snug", customInvalid || errors.coffeePrice ? "font-medium text-kirsche" : "text-roest")} role={customInvalid || errors.coffeePrice ? "alert" : undefined}>
              {customInvalid || errors.coffeePrice
                ? "Bitte einen Betrag wie 0,35 eingeben, höchstens 100 €."
                : "Lässt sich später jederzeit ändern."}
            </p>
          </div>
        </fieldset>

        {state.status === "error" && state.message && (
          <p role="alert" className="mt-6 rounded-2xl bg-[#F4D9D2] px-4 py-3 text-[0.9375rem] font-medium leading-snug text-[#7E2F1E]">
            {state.message}
          </p>
        )}

        <div className="mt-8">
          <Button type="submit" variant="accent" size="xl" className="w-full" loading={busy} disabled={customInvalid}>
            {created ? "Kasse steht" : busy ? "Kasse wird aufgestellt" : "Kasse anlegen"}
          </Button>
          <p className="mt-3 flex min-h-[2.25rem] items-end justify-center gap-2 text-center text-sm text-roest" aria-live="polite">
            {busy && (
              <span className="relative -mb-0.5 block h-9 w-7 shrink-0 lg:hidden" aria-hidden="true">
                <Steam active tone="warm" wisps={3} />
              </span>
            )}
            <span>{statusLine ?? "Kostenlos. Kein Konto, keine E-Mail-Adresse nötig."}</span>
          </p>
        </div>
      </form>

      {/* Vorschau: der Name auf dem Aufsteller */}
      <aside className="order-1 lg:sticky lg:top-8 lg:order-2" aria-label="Vorschau">
        <div className="relative flex items-center gap-5 overflow-hidden rounded-4xl bg-hafer p-5 sm:p-7 lg:block lg:p-10 lg:text-center">
          <div className="relative w-[34%] max-w-[132px] shrink-0 lg:mx-auto lg:w-[62%] lg:max-w-[240px]">
            <div className="pointer-events-none absolute -top-[18%] left-[44%] h-[62%] w-[70%] -translate-x-1/2" aria-hidden="true">
              <Steam active={busy} tone="auto" />
            </div>
            <WoodStand label={groupName || "Eure Kasse"} />
          </div>
          <div className="min-w-0 lg:mt-6">
            <p className="font-display text-xl font-semibold leading-snug text-espresso [overflow-wrap:anywhere] sm:text-2xl">
              {busy ? (created ? "Eure Kasse steht." : "Einen Moment …") : groupName.trim() || "Eure Kasse"}
            </p>
            <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-roest">
              {busy
                ? "Gleich bekommst du den QR-Code für die Maschine."
                : priceCents != null
                  ? `${centsToEuroLabel(priceCents)} je Tasse. Den QR-Code für die Maschine bekommst du direkt nach dem Anlegen.`
                  : "Den QR-Code für die Maschine bekommst du direkt nach dem Anlegen."}
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}
