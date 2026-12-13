import { describe, it, expect } from "vitest";
import { formatMillicents, suggestCoffeePriceCents } from "../lib/pricing";

const base = {
  machine_price_cents: 40_000, // 400 €
  machine_lifetime_cups: 5_000,
  beans_price_cents_per_kg: 1_800, // 18 €/kg
  grams_per_cup: 8,
  extras_cents_per_cup: 3,
};

describe("suggestCoffeePriceCents", () => {
  it("rechnet Maschine, Bohnen und Extras je Tasse und rundet auf 5 Cent auf", () => {
    const s = suggestCoffeePriceCents(base);
    expect(s.breakdown).toEqual({
      machine_millicents: 8_000, // 8 ct
      beans_millicents: 14_400, // 14,4 ct
      extras_millicents: 3_000,
    });
    expect(s.cost_millicents).toBe(25_400);
    expect(s.suggested_cents).toBe(30);
  });

  it("genau auf der 5-Cent-Grenze wird nicht weiter aufgerundet", () => {
    const s = suggestCoffeePriceCents({
      machine_price_cents: 50_000,
      machine_lifetime_cups: 10_000, // 5 ct
      beans_price_cents_per_kg: 2_000,
      grams_per_cup: 10, // 20 ct
      extras_cents_per_cup: 0,
    });
    expect(s.cost_millicents).toBe(25_000);
    expect(s.suggested_cents).toBe(25);
  });

  it("ein Tausendstel-Cent über der Grenze springt auf die nächste Stufe", () => {
    const s = suggestCoffeePriceCents({
      machine_price_cents: 1,
      machine_lifetime_cups: 1_000, // 0,001 ct
      beans_price_cents_per_kg: 2_500,
      grams_per_cup: 10, // 25 ct
      extras_cents_per_cup: 0,
    });
    expect(s.cost_millicents).toBe(25_001);
    expect(s.suggested_cents).toBe(30);
  });

  it("Maschinenanteil wird zugunsten der Kasse aufgerundet (kein Bruchteil geht verloren)", () => {
    const s = suggestCoffeePriceCents({ ...base, machine_price_cents: 10_000, machine_lifetime_cups: 3_000 });
    // 100 € / 3000 Tassen = 3,333… ct → 3334 Millicent
    expect(s.breakdown.machine_millicents).toBe(3_334);
  });

  it("alles null ergibt 0 Cent", () => {
    const s = suggestCoffeePriceCents({
      machine_price_cents: 0,
      machine_lifetime_cups: 1,
      beans_price_cents_per_kg: 0,
      grams_per_cup: 0,
      extras_cents_per_cup: 0,
    });
    expect(s.suggested_cents).toBe(0);
  });

  it("Ergebnis ist immer ein ganzzahliges Vielfaches von 5", () => {
    for (let price = 0; price <= 3_000; price += 137) {
      for (let grams = 5; grams <= 12; grams++) {
        const s = suggestCoffeePriceCents({ ...base, beans_price_cents_per_kg: price, grams_per_cup: grams });
        expect(Number.isInteger(s.suggested_cents)).toBe(true);
        expect(s.suggested_cents % 5).toBe(0);
        expect(s.suggested_cents * 1000).toBeGreaterThanOrEqual(s.cost_millicents);
        expect(s.suggested_cents * 1000 - s.cost_millicents).toBeLessThan(5_000);
      }
    }
  });

  it("lehnt Gleitkomma und unsinnige Werte ab", () => {
    expect(() => suggestCoffeePriceCents({ ...base, machine_price_cents: 399.99 })).toThrow(RangeError);
    expect(() => suggestCoffeePriceCents({ ...base, machine_lifetime_cups: 0 })).toThrow(RangeError);
    expect(() => suggestCoffeePriceCents({ ...base, grams_per_cup: -1 })).toThrow(RangeError);
    expect(() => suggestCoffeePriceCents({ ...base, extras_cents_per_cup: Number.NaN })).toThrow(RangeError);
  });
});

describe("formatMillicents", () => {
  it("zeigt Zehntel-Cent mit Komma", () => {
    expect(formatMillicents(14_400)).toBe("14,4 ct");
    expect(formatMillicents(8_000)).toBe("8 ct");
    expect(formatMillicents(3_334)).toBe("3,4 ct");
    expect(formatMillicents(0)).toBe("0 ct");
  });
});
