import { describe, it, expect } from "vitest";
import {
  paymentLabel,
  paymentsInvolving,
  preparePaymentsForViewer,
  safePaypalLink,
} from "../lib/settlement/open-payments";
import type { Transfer } from "../lib/settlement/calculate";

const t = (from: string, to: string, amount: number): Transfer => ({
  from_member_id: from,
  to_member_id: to,
  amount_cents: amount,
});

const names: Record<string, string> = { anna: "Anna", felix: "Felix", tom: "Tom" };
const nameOf = (id: string) => names[id] ?? "?";

describe("safePaypalLink", () => {
  it("baut den Link mit Komma als Dezimaltrenner", () => {
    expect(safePaypalLink("felixbredl", 60, "EUR")).toBe("https://paypal.me/felixbredl/0,60EUR");
  });
  it("gibt null statt einer Ausnahme bei ungültigem Namen", () => {
    expect(safePaypalLink("felix.bredl", 100, "EUR")).toBeNull();
    expect(safePaypalLink("", 100, "EUR")).toBeNull();
    expect(safePaypalLink(null, 100, "EUR")).toBeNull();
    expect(safePaypalLink(undefined, 100, "EUR")).toBeNull();
  });
  it("gibt null bei Betrag null, negativ oder nicht ganzzahlig", () => {
    expect(safePaypalLink("anna", 0, "EUR")).toBeNull();
    expect(safePaypalLink("anna", -5, "EUR")).toBeNull();
    expect(safePaypalLink("anna", 1.5, "EUR")).toBeNull();
  });
});

describe("preparePaymentsForViewer", () => {
  const handles = new Map<string, string | null>([
    ["anna", "anna99"],
    ["felix", "felixbredl"],
    ["tom", null],
  ]);

  it("setzt den PayPal-Link nur dort, wo der Betrachter zahlt", () => {
    const out = preparePaymentsForViewer(
      [t("felix", "anna", 320), t("tom", "anna", 150)],
      "felix",
      handles,
      "EUR",
    );
    expect(out[0].paypal_url).toBe("https://paypal.me/anna99/3,20EUR");
    expect(out[0].recipient_without_paypal).toBe(false);
    // Tom zahlt an Anna: Felix sieht keinen Link, also auch nicht Annas PayPal-Namen
    expect(out[1].paypal_url).toBeNull();
    expect(out[1].recipient_without_paypal).toBe(false);
  });

  it("markiert fehlenden PayPal-Namen beim Empfänger", () => {
    const [p] = preparePaymentsForViewer([t("felix", "tom", 200)], "felix", handles, "EUR");
    expect(p.paypal_url).toBeNull();
    expect(p.recipient_without_paypal).toBe(true);
  });

  it("verträgt ungültige alte PayPal-Namen ohne Absturz", () => {
    const broken = new Map<string, string | null>([["anna", "anna.alt"]]);
    const [p] = preparePaymentsForViewer([t("felix", "anna", 100)], "felix", broken, "EUR");
    expect(p.paypal_url).toBeNull();
    expect(p.recipient_without_paypal).toBe(true);
  });

  it("lässt Überweisungen ohne Betrag weg und gibt keine PayPal-Namen als Feld heraus", () => {
    const out = preparePaymentsForViewer([t("felix", "anna", 0), t("anna", "tom", 10)], "felix", handles, "EUR");
    expect(out).toHaveLength(1);
    expect(Object.keys(out[0]).sort()).toEqual(
      ["amount_cents", "from_member_id", "paypal_url", "recipient_without_paypal", "to_member_id"],
    );
  });

  it("nutzt die Währung der Kasse", () => {
    const [p] = preparePaymentsForViewer([t("felix", "anna", 1050)], "felix", handles, "CHF");
    expect(p.paypal_url).toBe("https://paypal.me/anna99/10,50CHF");
  });
});

describe("paymentsInvolving", () => {
  it("filtert nicht beteiligte Überweisungen heraus", () => {
    expect(paymentsInvolving([t("a", "b", 100), t("c", "d", 200)], "a")).toEqual([t("a", "b", 100)]);
  });

  it("zeigt Eingänge vor Ausgängen, jeweils größter Betrag zuerst", () => {
    const sorted = paymentsInvolving(
      [t("felix", "tom", 30), t("anna", "felix", 50), t("felix", "carl", 80), t("bob", "felix", 200)],
      "felix",
    );
    expect(sorted.map((x) => x.amount_cents)).toEqual([200, 50, 80, 30]);
  });

  it("lässt Überweisungen ohne Betrag weg", () => {
    expect(paymentsInvolving([t("a", "b", 0), t("a", "b", 100)], "a")).toEqual([t("a", "b", 100)]);
  });
});

describe("paymentLabel", () => {
  it("spricht den Betrachter direkt an", () => {
    expect(paymentLabel(t("felix", "anna", 1), "felix", nameOf)).toBe("Du zahlst an Anna");
    expect(paymentLabel(t("tom", "felix", 1), "felix", nameOf)).toBe("Tom zahlt dir");
    expect(paymentLabel(t("tom", "anna", 1), "felix", nameOf)).toBe("Tom zahlt an Anna");
  });
});
