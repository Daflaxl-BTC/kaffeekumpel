/**
 * Kostenrechner (SPEC 2.4): kostendeckender Tassenpreis.
 *
 * Alles in Integer: Beträge in Cents, Gewichte in Gramm. Zwischenwerte laufen
 * in Tausendstel-Cent ("Millicent"), damit auch 14,4 Cent Bohnen je Tasse ohne
 * Gleitkomma darstellbar sind.
 */

export interface PriceInput {
  /** Anschaffungspreis der Maschine in Cents. */
  machine_price_cents: number;
  /** Erwartete Lebensdauer in Tassen. */
  machine_lifetime_cups: number;
  /** Bohnenpreis je Kilogramm in Cents. */
  beans_price_cents_per_kg: number;
  /** Gramm Bohnen je Tasse. */
  grams_per_cup: number;
  /** Milch, Reiniger, Entkalker je Tasse in Cents. */
  extras_cents_per_cup: number;
}

export interface PriceSuggestion {
  /** Vorschlag, auf ganze 5 Cent aufgerundet. */
  suggested_cents: number;
  /** Tatsächliche Kosten je Tasse in Tausendstel-Cent. */
  cost_millicents: number;
  breakdown: {
    machine_millicents: number;
    beans_millicents: number;
    extras_millicents: number;
  };
}

export const PRICE_DEFAULTS = {
  machine_lifetime_cups: 10_000,
  grams_per_cup: 8,
  extras_cents_per_cup: 0,
} as const;

const STEP_CENTS = 5;

function assertInt(name: string, value: number, min: number): void {
  if (!Number.isInteger(value) || value < min) {
    throw new RangeError(`${name} muss eine ganze Zahl >= ${min} sein (war ${value})`);
  }
}

/** Ganzzahlige Division, aufgerundet (für nichtnegative Integer exakt). */
function divCeil(a: number, b: number): number {
  const shifted = a + b - 1;
  return (shifted - (shifted % b)) / b;
}

export function suggestCoffeePriceCents(input: PriceInput): PriceSuggestion {
  assertInt("machine_price_cents", input.machine_price_cents, 0);
  assertInt("machine_lifetime_cups", input.machine_lifetime_cups, 1);
  assertInt("beans_price_cents_per_kg", input.beans_price_cents_per_kg, 0);
  assertInt("grams_per_cup", input.grams_per_cup, 0);
  assertInt("extras_cents_per_cup", input.extras_cents_per_cup, 0);

  // Maschine: Cents je Tasse = Preis / Lebensdauer, zugunsten der Kasse aufgerundet.
  const machine = divCeil(input.machine_price_cents * 1000, input.machine_lifetime_cups);
  // Bohnen: (Cents je kg) × (g je Tasse) / 1000 g = Cents; × 1000 = Millicent. Exakt.
  const beans = input.beans_price_cents_per_kg * input.grams_per_cup;
  const extras = input.extras_cents_per_cup * 1000;
  const total = machine + beans + extras;

  return {
    suggested_cents: divCeil(total, STEP_CENTS * 1000) * STEP_CENTS,
    cost_millicents: total,
    breakdown: {
      machine_millicents: machine,
      beans_millicents: beans,
      extras_millicents: extras,
    },
  };
}

/** 14400 → "14,4 ct", 8000 → "8 ct". Auf Zehntel-Cent aufgerundet. */
export function formatMillicents(millicents: number): string {
  const tenths = divCeil(Math.max(0, Math.trunc(millicents)), 100);
  const whole = (tenths - (tenths % 10)) / 10;
  const frac = tenths % 10;
  return frac === 0 ? `${whole} ct` : `${whole},${frac} ct`;
}
