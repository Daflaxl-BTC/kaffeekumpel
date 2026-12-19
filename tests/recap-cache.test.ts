import { describe, it, expect } from "vitest";
import {
  applyRecapTexts,
  defaultRecapRef,
  isRecapRefAllowed,
  parseRecapTexts,
  pickRecapTexts,
  recapCacheKind,
} from "../lib/recap/cache";
import type { RecapInput } from "../lib/recap/types";

// Kostenbremse für den Rückblick: Texte höchstens einmal je Kasse, Zeitraum und
// Tag vom Modell, und nur für Zeiträume, die es für die Kasse wirklich gibt.

const base = {
  group: { name: "Büro", slug: "H3K7QP", coffee_price_cents: 40, currency: "EUR" },
  period: { type: "month", from: "2026-12-01", to: "2027-01-01", label_de: "Dezember 2026", short_label_de: "Dezember" },
  stats: {
    total_coffees: 20,
    total_spend_cents: 0,
    avg_price_cents: 40,
    top_drinker: null,
    top_buyer: null,
    peak_day: null,
    quietest_streak_days: 0,
  },
  members: [
    { id: "a", name: "Anna", coffees: 12, spend_cents: 0, avatar_initial: "A", archetype: "steady" },
    { id: "b", name: "Bernd", coffees: 8, spend_cents: 0, avatar_initial: "B", archetype: "steady" },
  ],
  transfers: [],
  daily: [],
  headline_title: "",
  fun_fact: "",
  qr_data_url: "",
  group_url: "",
} as unknown as RecapInput;

describe("recapCacheKind", () => {
  it("passt in die Spalte kind (höchstens 40 Zeichen)", () => {
    expect(recapCacheKind("month", "2026-12")).toBe("recap:month:2026-12");
    expect(recapCacheKind("year", "2026").length).toBeLessThanOrEqual(40);
  });
});

describe("parseRecapTexts", () => {
  it("liest nur fertige Einträge", () => {
    expect(parseRecapTexts({ status: "pending" })).toBeNull();
    expect(parseRecapTexts({ status: "failed" })).toBeNull();
    expect(parseRecapTexts(null)).toBeNull();
    expect(parseRecapTexts({ status: "ready", headline_title: 5, fun_fact: "x" })).toBeNull();
  });

  it("verwirft unbrauchbare Kommentare, ohne den Rest zu verlieren", () => {
    const texts = parseRecapTexts({
      status: "ready",
      headline_title: "Dezember in Bohnen",
      fun_fact: "20 Tassen.",
      comments: { a: "Anna, 12 Tassen.", b: 7, c: "" },
    });
    expect(texts).toEqual({ headline_title: "Dezember in Bohnen", fun_fact: "20 Tassen.", comments: { a: "Anna, 12 Tassen." } });
  });
});

describe("applyRecapTexts", () => {
  it("setzt gespeicherte Texte auf frische Zahlen", () => {
    const out = applyRecapTexts(base, { headline_title: "Dezember in Bohnen", fun_fact: "20 Tassen.", comments: { a: "Anna, stark." } });
    expect(out.headline_title).toBe("Dezember in Bohnen");
    expect(out.stats.total_coffees).toBe(20);
    expect(out.members[0]!.personal_comment).toBe("Anna, stark.");
  });

  it("gibt neuen Mitgliedern und leeren Texten den Textbaustein", () => {
    const out = applyRecapTexts(base, { headline_title: "", fun_fact: "", comments: {} });
    expect(out.headline_title).toBe("Dezember: Der Rückblick");
    expect(out.fun_fact.length).toBeGreaterThan(0);
    expect(out.members[1]!.personal_comment).toContain("Bernd");
  });

  it("übersteht den Rundweg über den Speicher", () => {
    const first = applyRecapTexts(base, { headline_title: "T", fun_fact: "F", comments: { a: "A", b: "B" } });
    const stored = { status: "ready", ...pickRecapTexts(first) };
    expect(applyRecapTexts(base, parseRecapTexts(stored)!)).toEqual(first);
  });
});

describe("isRecapRefAllowed", () => {
  const created = new Date("2026-10-15T09:00:00Z");
  const now = new Date("2026-12-19T09:00:00Z");

  it("erlaubt Monate von der Gründung bis heute", () => {
    expect(isRecapRefAllowed("month", "2026-10", created, now)).toBe(true);
    expect(isRecapRefAllowed("month", "2026-12", created, now)).toBe(true);
  });

  it("lehnt Monate davor, danach und Unsinn ab", () => {
    expect(isRecapRefAllowed("month", "2026-09", created, now)).toBe(false);
    expect(isRecapRefAllowed("month", "2027-01", created, now)).toBe(false);
    expect(isRecapRefAllowed("month", "1999-01", created, now)).toBe(false);
    expect(isRecapRefAllowed("month", "2026-13", created, now)).toBe(false);
    expect(isRecapRefAllowed("month", "2026-1", created, now)).toBe(false);
    expect(isRecapRefAllowed("month", "2026", created, now)).toBe(false);
  });

  it("rechnet in deutscher Zeit: kurz nach Mitternacht am Monatsersten zählt der neue Monat", () => {
    const silvester = new Date("2026-12-31T23:30:00Z"); // in Berlin schon 1. Januar
    expect(isRecapRefAllowed("month", "2027-01", created, silvester)).toBe(true);
  });

  it("erlaubt Jahre von der Gründung bis heute", () => {
    expect(isRecapRefAllowed("year", "2026", created, now)).toBe(true);
    expect(isRecapRefAllowed("year", "2025", created, now)).toBe(false);
    expect(isRecapRefAllowed("year", "2027", created, now)).toBe(false);
    expect(isRecapRefAllowed("year", "2026-12", created, now)).toBe(false);
  });
});

describe("defaultRecapRef", () => {
  it("nimmt den letzten abgeschlossenen Monat", () => {
    expect(defaultRecapRef("month", new Date("2026-10-15T09:00:00Z"), new Date("2026-12-19T09:00:00Z"))).toBe("2026-11");
    expect(defaultRecapRef("month", new Date("2025-03-01T09:00:00Z"), new Date("2026-01-10T09:00:00Z"))).toBe("2025-12");
  });

  it("nimmt den Gründungsmonat, wenn es die Kasse vorher nicht gab", () => {
    const created = new Date("2026-12-05T09:00:00Z");
    const now = new Date("2026-12-19T09:00:00Z");
    const ref = defaultRecapRef("month", created, now);
    expect(ref).toBe("2026-12");
    expect(isRecapRefAllowed("month", ref, created, now)).toBe(true);
  });

  it("liefert für Jahre immer einen erlaubten Wert", () => {
    const created = new Date("2026-12-05T09:00:00Z");
    const now = new Date("2026-12-19T09:00:00Z");
    expect(defaultRecapRef("year", created, now)).toBe("2026");
    expect(defaultRecapRef("year", new Date("2024-05-01T09:00:00Z"), now)).toBe("2025");
  });
});
