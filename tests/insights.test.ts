import { describe, it, expect } from "vitest";
import { forecastBeans, forecastSentence, isBeanProduct } from "../lib/insights/forecast";
import {
  buildRoundIcs,
  formatSlotTime,
  nextOccurrence,
  planCoffeeTimes,
  plannerSentence,
} from "../lib/insights/planner";
import { atMachineSentence, computeLive, roundCooldownSeconds } from "../lib/live";

const NOW = new Date("2026-12-15T10:00:00.000Z"); // Dienstag, 11:00 in Berlin
const DAY = 86_400_000;
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

function coffees(n: number, startAgoMs: number, stepMs: number) {
  return Array.from({ length: n }, (_, i) => ({ type: "coffee", created_at: ago(startAgoMs - i * stepMs) }));
}

describe("Bohnenprognose", () => {
  const products = [
    { id: "p-beans", name: "Bohnen" },
    { id: "p-milk", name: "Milch" },
  ];

  it("erkennt Bohnen am Namen, Zubehör nicht", () => {
    expect(isBeanProduct("Bohnen")).toBe(true);
    expect(isBeanProduct("Espresso Crema 1kg")).toBe(true);
    expect(isBeanProduct("Lavazza Kaffee")).toBe(true);
    expect(isBeanProduct("Kaffeefilter")).toBe(false);
    expect(isBeanProduct("Kaffeemilch")).toBe(false);
    expect(isBeanProduct("Reinigungstabs")).toBe(false);
    expect(isBeanProduct("Milch")).toBe(false);
  });

  it("ohne Bohnenkauf: unbekannt, kein Satz", () => {
    const f = forecastBeans({ events: coffees(10, 5 * DAY, 3_600_000), products, now: NOW });
    expect(f.status).toBe("unknown");
    expect(forecastSentence(f)).toBeNull();
  });

  it("rechnet Resttage aus 14-Tage-Verbrauch gegen den letzten Kauf (1 kg angenommen)", () => {
    // Kauf vor 10 Tagen, seitdem 100 Tassen à 8 g = 800 g verbraucht, 200 g übrig.
    // 14-Tage-Verbrauch: 100 Tassen → 800 g / 14 Tage. 200 × 14 / 800 = 3,5 → 3 Tage.
    const events = [
      { type: "purchase", created_at: ago(10 * DAY), product_id: "p-beans", cost_cents: 1799 },
      ...coffees(100, 10 * DAY - 60_000, 8_000_000),
    ];
    const f = forecastBeans({ events, products, now: NOW });
    expect(f.remaining_grams).toBe(200);
    expect(f.cups_last_14d).toBe(100);
    expect(f.days_left).toBe(3);
    expect(f.status).toBe("low");
    expect(f.assumed_package).toBe(true);
    expect(forecastSentence(f)).toBe("Bohnen reichen noch etwa 3 Tage.");
  });

  it("nutzt Kilopreis und Gramm je Tasse aus den Einstellungen", () => {
    // 36 € bei 18 €/kg = 2000 g. 50 Tassen à 10 g = 500 g, Rest 1500 g.
    // 1500 × 14 / (50 × 10) = 42 Tage.
    const events = [
      { type: "purchase", created_at: ago(7 * DAY), product_id: "p-beans", cost_cents: 3600 },
      ...coffees(50, 7 * DAY - 60_000, 10_000_000),
    ];
    const f = forecastBeans({ events, products, grams_per_cup: 10, beans_price_cents_per_kg: 1800, now: NOW });
    expect(f.remaining_grams).toBe(1500);
    expect(f.days_left).toBe(42);
    expect(f.status).toBe("ok");
    expect(f.assumed_package).toBe(false);
  });

  it("zählt nur den jüngsten Bohnenkauf, andere Produkte gar nicht", () => {
    const events = [
      { type: "purchase", created_at: ago(40 * DAY), product_id: "p-beans", cost_cents: 1500 },
      { type: "purchase", created_at: ago(2 * DAY), product_id: "p-beans", cost_cents: 1500 },
      { type: "purchase", created_at: ago(1 * DAY), product_id: "p-milk", cost_cents: 129 },
      ...coffees(20, 13 * DAY, 3_600_000), // alle VOR dem jüngsten Kauf
    ];
    const f = forecastBeans({ events, products, now: NOW });
    expect(f.last_purchase_at).toBe(ago(2 * DAY));
    expect(f.remaining_grams).toBe(1000);
  });

  it("aufgebraucht: Status empty, nie negative Gramm", () => {
    const events = [
      { type: "purchase", created_at: ago(13 * DAY), product_id: "p-beans", cost_cents: 1500 },
      ...coffees(200, 13 * DAY - 60_000, 5_000_000),
    ];
    const f = forecastBeans({ events, products, now: NOW });
    expect(f.remaining_grams).toBe(0);
    expect(f.status).toBe("empty");
    expect(f.days_left).toBe(0);
  });

  it("kein Verbrauch in 14 Tagen: keine Tagesangabe", () => {
    const events = [{ type: "purchase", created_at: ago(3 * DAY), product_id: "p-beans", cost_cents: 1500 }];
    const f = forecastBeans({ events, products, now: NOW });
    expect(f.status).toBe("ok");
    expect(f.days_left).toBeNull();
    expect(forecastSentence(f)).toBeNull();
  });

  it("Satz für einen Tag und für heute", () => {
    const base = { remaining_grams: 10, last_purchase_at: null, cups_last_14d: 1, assumed_package: true };
    expect(forecastSentence({ status: "low", days_left: 1, ...base })).toBe("Bohnen reichen noch etwa einen Tag.");
    expect(forecastSentence({ status: "low", days_left: 0, ...base })).toContain("nur noch für heute");
  });
});

describe("Kaffeerunden-Planer", () => {
  it("findet das häufigste 30-Minuten-Fenster je Wochentag in Berliner Zeit", () => {
    // Dienstage 08:35 UTC = 09:35 MEZ → Fenster 9:30
    const events = [
      { type: "coffee", created_at: "2026-12-08T08:35:00Z" },
      { type: "coffee", created_at: "2026-12-08T08:50:00Z" },
      { type: "coffee", created_at: "2026-12-01T08:31:00Z" },
      { type: "coffee", created_at: "2026-12-01T08:59:59Z" },
      { type: "coffee", created_at: "2026-12-01T13:00:00Z" }, // 14:00, nur einmal
      { type: "cleaning", created_at: "2026-12-08T08:40:00Z" }, // zählt nicht
    ];
    const plan = planCoffeeTimes(events, NOW);
    expect(plan.by_weekday[1]).toEqual({ weekday: 2, start_minute: 570, count: 4 });
    expect(plan.by_weekday[0]).toBeNull();
    expect(plan.best).toEqual({ weekday: 2, start_minute: 570, count: 4 });
    expect(plannerSentence(plan.best!)).toBe("Eure übliche Kaffeezeit: dienstags gegen 9:30");
  });

  it("berücksichtigt die Sommerzeit", () => {
    // 14. Juli 2026 (Dienstag) 07:40 UTC = 09:40 MESZ
    const now = new Date("2026-07-20T12:00:00Z");
    const events = Array.from({ length: 3 }, () => ({ type: "coffee", created_at: "2026-07-14T07:40:00Z" }));
    expect(planCoffeeTimes(events, now).best).toEqual({ weekday: 2, start_minute: 570, count: 3 });
  });

  it("zu wenig Daten oder zu alte Daten: kein Vorschlag", () => {
    const zweimal = [
      { type: "coffee", created_at: "2026-12-08T08:35:00Z" },
      { type: "coffee", created_at: "2026-12-08T08:36:00Z" },
    ];
    expect(planCoffeeTimes(zweimal, NOW).best).toBeNull();
    const alt = Array.from({ length: 5 }, () => ({ type: "coffee", created_at: "2026-10-06T08:35:00Z" }));
    expect(planCoffeeTimes(alt, NOW).best).toBeNull();
  });

  it("formatiert Uhrzeiten ohne führende Null bei der Stunde", () => {
    expect(formatSlotTime(570)).toBe("9:30");
    expect(formatSlotTime(840)).toBe("14:00");
    expect(formatSlotTime(0)).toBe("0:00");
  });

  it("nächster Termin: heute nur, wenn die Zeit noch bevorsteht", () => {
    const slot = { weekday: 2, start_minute: 570, count: 4 };
    // NOW ist Dienstag 11:00 Berlin → 9:30 ist vorbei → nächster Dienstag
    expect(nextOccurrence(slot, NOW)).toEqual({ year: 2026, month: 12, day: 22 });
    expect(nextOccurrence(slot, new Date("2026-12-15T07:00:00Z"))).toEqual({ year: 2026, month: 12, day: 15 });
    // Freitag von Dienstag aus, über den Jahreswechsel
    expect(nextOccurrence({ weekday: 5, start_minute: 600, count: 3 }, new Date("2026-12-29T12:00:00Z"))).toEqual({
      year: 2027,
      month: 1,
      day: 1,
    });
  });

  it("Kalenderdatei: wöchentlicher Termin mit Zeitzone, ohne Personennamen", () => {
    const ics = buildRoundIcs({
      slot: { weekday: 2, start_minute: 570, count: 4 },
      groupName: "Büro 2. OG; Nord",
      groupSlug: "H3K7QP",
      url: "https://kaffeekumpel.eu/g/H3K7QP",
      now: NOW,
    });
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART;TZID=Europe/Berlin:20261222T093000");
    expect(ics).toContain("DTEND;TZID=Europe/Berlin:20261222T094500");
    expect(ics).toContain("RRULE:FREQ=WEEKLY;BYDAY=TU");
    expect(ics).toContain("SUMMARY:Kaffeerunde Büro 2. OG\\; Nord");
    expect(ics).toContain("BEGIN:VTIMEZONE");
    expect(ics.split("\r\n").every((l) => !l.includes("\n"))).toBe(true);
  });
});

describe("Live-Kaffeerunde", () => {
  const names = new Map([
    ["a", "Anna"],
    ["t", "Tom"],
    ["e", "Eva"],
  ]);
  const MIN = 60_000;

  it("an der Maschine: Kaffee in den letzten 10 Minuten, je Person das jüngste Event", () => {
    const live = computeLive(
      [
        { member_id: "a", type: "coffee", created_at: ago(9 * MIN) },
        { member_id: "a", type: "coffee", created_at: ago(2 * MIN) },
        { member_id: "t", type: "coffee", created_at: ago(5 * MIN) },
        { member_id: "e", type: "coffee", created_at: ago(10 * MIN) }, // genau 10 min: raus
        { member_id: "e", type: "cleaning", created_at: ago(1 * MIN) }, // kein Kaffee
        { member_id: "x", type: "coffee", created_at: ago(1 * MIN) }, // unbekanntes Mitglied
      ],
      names,
      NOW,
    );
    expect(live.window_minutes).toBe(10);
    expect(live.at_machine).toEqual([
      { member_id: "a", name: "Anna", at: ago(2 * MIN) },
      { member_id: "t", name: "Tom", at: ago(5 * MIN) },
    ]);
    expect(live.round).toBeNull();
  });

  it("Runde ist 15 Minuten sichtbar, die jüngste gewinnt", () => {
    const live = computeLive(
      [
        { member_id: "a", type: "round", created_at: ago(14 * MIN) },
        { member_id: "t", type: "round", created_at: ago(3 * MIN) },
        { member_id: "e", type: "round", created_at: ago(16 * MIN) },
      ],
      names,
      NOW,
    );
    expect(live.round).toEqual({ called_by: { member_id: "t", name: "Tom" }, at: ago(3 * MIN) });
    expect(computeLive([{ member_id: "a", type: "round", created_at: ago(15 * MIN) }], names, NOW).round).toBeNull();
  });

  it("Sperrfrist: 30 Minuten je Person", () => {
    expect(roundCooldownSeconds(null, NOW)).toBe(0);
    expect(roundCooldownSeconds(ago(31 * MIN), NOW)).toBe(0);
    expect(roundCooldownSeconds(ago(30 * MIN), NOW)).toBe(0);
    expect(roundCooldownSeconds(ago(29 * MIN), NOW)).toBe(60);
    expect(roundCooldownSeconds(ago(0), NOW)).toBe(1800);
  });

  it("Satz für das Banner", () => {
    expect(atMachineSentence([], false)).toBeNull();
    expect(atMachineSentence(["Anna"], false)).toBe("Anna ist gerade an der Maschine. Kommst du dazu?");
    expect(atMachineSentence(["Anna", "Tom"], false)).toBe("Anna und Tom sind gerade an der Maschine. Kommst du dazu?");
    expect(atMachineSentence(["Anna", "Tom", "Eva"], true)).toBe("Anna, Tom und Eva sind gerade an der Maschine.");
  });
});
