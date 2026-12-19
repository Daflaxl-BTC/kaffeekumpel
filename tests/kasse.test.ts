import { describe, it, expect } from "vitest";
import { parseCarry, settleWithKasse, type CarryEntry, type SettlementEvent } from "../lib/settlement/calculate";
import { pickKasseHolder } from "../lib/api/settlement";

const coffee = (member_id: string, n = 1): SettlementEvent[] =>
  Array.from({ length: n }, () => ({ member_id, type: "coffee" as const }));
const purchase = (member_id: string, cost_cents: number): SettlementEvent => ({ member_id, type: "purchase", cost_cents });

const sumOf = (xs: { amount_cents: number }[]) => xs.reduce((a, x) => a + x.amount_cents, 0);
const bal = (r: { balances: { member_id: string; balance_cents: number }[] }, id: string) =>
  r.balances.find((b) => b.member_id === id)?.balance_cents ?? 0;

describe("settleWithKasse", () => {
  const ids = ["anna", "bernd", "tester"];

  it("Überschuss: alle zahlen ihren Verbrauch, der Rest wird Kassenbestand bei der Verwahrerin", () => {
    // Tester kauft für 1,29 und trinkt 2, Anna und Bernd trinken je 1 (Preis 0,40).
    const events = [purchase("tester", 129), ...coffee("tester", 2), ...coffee("anna"), ...coffee("bernd")];
    const r = settleWithKasse(events, 40, ids, { holderId: "tester" });

    expect(bal(r, "tester")).toBe(49);
    expect(sumOf(r.transfers)).toBe(80);
    expect(r.transfers.every((t) => t.to_member_id === "tester")).toBe(true);
    expect(r.kasse_cents).toBe(0);
    expect(r.kasse_after_cents).toBe(31);
    expect(r.kasse_holder_after_id).toBe("tester");
    expect(r.carry).toEqual([{ member_id: "tester", cents: -31, kind: "kasse" }]);
  });

  it("der Kassenbestand zählt nicht zum persönlichen Stand, wird aber beim nächsten Einkauf verrechnet", () => {
    const carry: CarryEntry[] = [{ member_id: "tester", cents: -31, kind: "kasse" }];
    // Nächster Zeitraum: Tester kauft für 5,00, Anna und Bernd trinken je 5 (zusammen 4,00).
    const events = [purchase("tester", 500), ...coffee("anna", 5), ...coffee("bernd", 5)];
    const r = settleWithKasse(events, 40, ids, { carry, holderId: "tester" });

    expect(bal(r, "tester")).toBe(500);
    expect(r.kasse_cents).toBe(31);
    expect(r.kasse_holder_id).toBe("tester");
    // 4,00 kommen von den anderen, 0,31 aus der Kasse, 0,69 bleiben als Guthaben stehen.
    expect(sumOf(r.transfers)).toBe(400);
    expect(r.kasse_after_cents).toBe(0);
    expect(r.carry).toEqual([{ member_id: "tester", cents: 69, kind: "personal" }]);
  });

  it("ein stehen gebliebenes Guthaben erscheint im nächsten Zeitraum als persönlicher Stand", () => {
    const carry: CarryEntry[] = [{ member_id: "tester", cents: 69, kind: "personal" }];
    const r = settleWithKasse([...coffee("anna", 2)], 40, ids, { carry, holderId: "tester" });
    expect(bal(r, "tester")).toBe(69);
    expect(r.transfers).toEqual([{ from_member_id: "anna", to_member_id: "tester", amount_cents: 80 }]);
    // 0,69 Guthaben ausgezahlt, 0,11 Überschuss in die Kasse.
    expect(r.carry).toEqual([{ member_id: "tester", cents: -11, kind: "kasse" }]);
  });

  it("Fehlbetrag mit mehreren Auslegenden: niemand zahlt mehr als er schuldet", () => {
    // Früher zahlte der Schuldner hier mehr als seine Schuld.
    const events = [purchase("anna", 300), purchase("bernd", 300), ...coffee("tester", 2)];
    const r = settleWithKasse(events, 50, ids, { holderId: "tester" });
    expect(sumOf(r.transfers)).toBe(100);
    expect(r.transfers.every((t) => t.from_member_id === "tester")).toBe(true);
    const carried = r.carry.reduce((a, c) => a + c.cents, 0);
    expect(carried).toBe(500);
    expect(r.carry.every((c) => c.kind === "personal" && c.cents > 0)).toBe(true);
  });

  it("niemand hat eingekauft: die Verwahrerin sammelt ein, nichts verfällt", () => {
    const r = settleWithKasse([...coffee("anna", 3), ...coffee("bernd", 1), ...coffee("tester", 1)], 40, ids, { holderId: "tester" });
    expect(sumOf(r.transfers)).toBe(160);
    expect(r.transfers.every((t) => t.to_member_id === "tester")).toBe(true);
    // Auch der eigene Kaffee der Verwahrerin liegt jetzt in der Kasse.
    expect(r.kasse_after_cents).toBe(200);
  });

  it("wechselt die Verwahrung, wandert der Bestand mit der nächsten Abrechnung zur neuen Person", () => {
    const carry: CarryEntry[] = [{ member_id: "anna", cents: -200, kind: "kasse" }];
    const r = settleWithKasse([], 40, ids, { carry, holderId: "tester" });
    expect(r.kasse_cents).toBe(200);
    expect(r.transfers).toEqual([{ from_member_id: "anna", to_member_id: "tester", amount_cents: 200 }]);
    expect(r.carry).toEqual([{ member_id: "tester", cents: -200, kind: "kasse" }]);
  });

  it("Erhaltung: Summe der Überträge = Summe aller Stände minus Kassenbestand", () => {
    const carry: CarryEntry[] = [
      { member_id: "tester", cents: -137, kind: "kasse" },
      { member_id: "anna", cents: 45, kind: "personal" },
    ];
    const events = [purchase("bernd", 999), ...coffee("anna", 7), ...coffee("tester", 3), ...coffee("bernd", 11)];
    const r = settleWithKasse(events, 35, ids, { carry, holderId: "tester" });
    const personalSum = r.balances.reduce((a, b) => a + b.balance_cents, 0);
    const carrySum = r.carry.reduce((a, c) => a + c.cents, 0);
    expect(carrySum).toBe(personalSum - r.kasse_cents);
    for (const t of r.transfers) {
      expect(Number.isInteger(t.amount_cents)).toBe(true);
      expect(t.amount_cents).toBeGreaterThan(0);
    }
  });

  it("ohne Überträge und ausgeglichen: wie bisher, keine Kasse", () => {
    const events = [purchase("anna", 80), ...coffee("bernd", 2)];
    const r = settleWithKasse(events, 40, ["anna", "bernd"]);
    expect(r.transfers).toEqual([{ from_member_id: "bernd", to_member_id: "anna", amount_cents: 80 }]);
    expect(r.carry).toEqual([]);
    expect(r.kasse_after_cents).toBe(0);
  });
});

describe("parseCarry", () => {
  it("liest gültige Einträge und verwirft den Rest", () => {
    expect(
      parseCarry([
        { member_id: "a", cents: -31, kind: "kasse" },
        { member_id: "b", cents: 69, kind: "personal" },
        { member_id: "c", cents: 10, kind: "kasse" },
        { member_id: "d", cents: 1.5, kind: "personal" },
        { member_id: "", cents: 5, kind: "personal" },
        { member_id: "e", cents: 0, kind: "personal" },
        "kaputt",
        null,
      ]),
    ).toEqual([
      { member_id: "a", cents: -31, kind: "kasse" },
      { member_id: "b", cents: 69, kind: "personal" },
    ]);
    expect(parseCarry(undefined)).toEqual([]);
    expect(parseCarry("[]")).toEqual([]);
  });
});

describe("pickKasseHolder", () => {
  const anna = { id: "anna", role: "admin" as const, created_at: "2026-01-01T00:00:00Z" };
  const bernd = { id: "bernd", role: "admin" as const, created_at: "2026-02-01T00:00:00Z" };
  const clara = { id: "clara", role: "member" as const, created_at: "2025-12-01T00:00:00Z" };

  it("wer schon Kassengeld verwahrt und noch dabei ist, behält es", () => {
    expect(pickKasseHolder([{ member_id: "clara", cents: -500, kind: "kasse" }], [anna, bernd, clara])).toBe("clara");
  });

  it("sonst die dienstälteste Verwalterin, auch wenn die bisherige Person gegangen ist", () => {
    expect(pickKasseHolder([], [bernd, clara, anna])).toBe("anna");
    expect(pickKasseHolder([{ member_id: "weg", cents: -500, kind: "kasse" }], [bernd, clara])).toBe("bernd");
  });

  it("ohne Verwalterin entscheidet die Rechnung", () => {
    expect(pickKasseHolder([], [clara])).toBe(null);
  });
});

describe("Kasse übergeben", () => {
  it("meldet, wer wie viel verwahrt", () => {
    const r = settleWithKasse([], 40, ["a", "b"], { carry: [{ member_id: "a", cents: -80, kind: "kasse" }], holderId: "a" });
    expect(r.kasse_held).toEqual([{ member_id: "a", cents: 80 }]);
    expect(r.transfers).toEqual([]);
    expect(r.kasse_after_cents).toBe(80);
    expect(r.kasse_holder_after_id).toBe("a");
  });

  it("wechselt die Verwahrerin, überweist die bisherige den Bestand an die neue", () => {
    const r = settleWithKasse([], 40, ["a", "b"], { carry: [{ member_id: "a", cents: -80, kind: "kasse" }], holderId: "b" });
    expect(r.transfers).toEqual([{ from_member_id: "a", to_member_id: "b", amount_cents: 80 }]);
    expect(r.carry).toEqual([{ member_id: "b", cents: -80, kind: "kasse" }]);
    expect(r.kasse_after_cents).toBe(80);
    expect(r.kasse_holder_after_id).toBe("b");
  });

  it("nach der Übergabe verwahrt die bisherige Person nichts mehr", () => {
    const first = settleWithKasse([], 40, ["a", "b"], { carry: [{ member_id: "a", cents: -80, kind: "kasse" }], holderId: "b" });
    const next = settleWithKasse([], 40, ["a", "b"], { carry: first.carry, holderId: "b" });
    expect(next.kasse_held).toEqual([{ member_id: "b", cents: 80 }]);
    expect(next.transfers).toEqual([]);
  });

  it("die Übergabe verrechnet sich mit dem, was im Zeitraum sonst anfällt", () => {
    // b trinkt zwei Kaffee (0,80), a verwahrt 0,80 und übergibt an b: b schuldet 0,80 und bekommt 0,80 von a plus den eigenen Überschuss.
    const events = [
      { member_id: "b", type: "coffee" as const },
      { member_id: "b", type: "coffee" as const },
    ];
    const r = settleWithKasse(events, 40, ["a", "b"], { carry: [{ member_id: "a", cents: -80, kind: "kasse" }], holderId: "b" });
    const total = r.transfers.reduce((sum, t) => sum + t.amount_cents, 0);
    expect(r.transfers.every((t) => t.from_member_id === "a" && t.to_member_id === "b")).toBe(true);
    expect(total).toBe(80);
    expect(r.kasse_after_cents).toBe(160);
    expect(r.kasse_holder_after_id).toBe("b");
  });
});
