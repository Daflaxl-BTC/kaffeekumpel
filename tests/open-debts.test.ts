import { describe, it, expect } from "vitest";
import { isMissingFunction, presentOpenDebts } from "../lib/api/settlement";

const members = [
  { id: "a", name: "Anna", paypal_handle: "annamuster" },
  { id: "b", name: "Bernd", paypal_handle: null },
  { id: "c", name: "Clara", paypal_handle: "kein gültiger name!" },
];

const row = (over: Partial<{ id: string; from_member_id: string; to_member_id: string; amount_cents: number }>) => ({
  id: "d1",
  from_member_id: "b",
  to_member_id: "a",
  amount_cents: 520,
  created_at: "2026-12-13T10:00:00Z",
  ...over,
});

describe("presentOpenDebts", () => {
  it("baut den paypal.me-Link mit Betrag in Euro und Cent", () => {
    const [d] = presentOpenDebts([row({})], members, "EUR");
    expect(d!.from_name).toBe("Bernd");
    expect(d!.to_name).toBe("Anna");
    expect(d!.paypal_url).toBe("https://paypal.me/annamuster/5,20EUR");
  });

  it("liefert keinen Link, wenn der PayPal-Name fehlt oder ungültig ist", () => {
    const [ohne, kaputt] = presentOpenDebts(
      [row({ id: "d2", from_member_id: "a", to_member_id: "b" }), row({ id: "d3", from_member_id: "a", to_member_id: "c" })],
      members,
      "EUR",
    );
    expect(ohne!.paypal_url).toBe(null);
    expect(kaputt!.paypal_url).toBe(null);
  });

  it("nennt ehemalige Mitglieder ohne Namen und bleibt bei kleinen Beträgen in Cents genau", () => {
    const [d] = presentOpenDebts([row({ from_member_id: "weg", amount_cents: 40 })], members, "EUR");
    expect(d!.from_name).toBe("Ehemaliges Mitglied");
    expect(d!.paypal_url).toBe("https://paypal.me/annamuster/0,40EUR");
  });
});

describe("isMissingFunction", () => {
  it("erkennt die fehlende Datenbankfunktion, aber keinen anderen Fehler", () => {
    expect(isMissingFunction("PGRST202")).toBe(true);
    expect(isMissingFunction("42883")).toBe(true);
    expect(isMissingFunction("23505")).toBe(false);
    expect(isMissingFunction(undefined)).toBe(false);
  });
});
