import { describe, it, expect } from "vitest";
import { buildFeedIcs, firstOccurrence } from "../lib/calendar/feed";
import {
  CoffeeTimesInputSchema,
  coffeeTimePhrase,
  coffeeTimesSentence,
  mergeCoffeeTimes,
  parseCoffeeTimes,
  weekdaysPhrase,
  type CoffeeTime,
} from "../lib/calendar/times";
import { calendarLinks, feedToken, isValidFeedToken } from "../lib/calendar/token";

const now = new Date("2026-12-18T10:00:00Z"); // Freitag
const werktags: CoffeeTime = { id: "a1", weekdays: [1, 2, 3, 4, 5], start_minute: 570, created_at: "2026-12-16T08:00:00Z" };

describe("Kaffeezeiten", () => {
  it("formuliert Wochentage und Uhrzeit", () => {
    expect(weekdaysPhrase([1, 2, 3, 4, 5])).toBe("werktags");
    expect(weekdaysPhrase([1, 2, 3, 4, 5, 6, 7])).toBe("täglich");
    expect(weekdaysPhrase([2])).toBe("dienstags");
    expect(weekdaysPhrase([1, 3, 5])).toBe("montags, mittwochs und freitags");
    expect(coffeeTimePhrase(werktags)).toBe("werktags um 9:30 Uhr");
    expect(coffeeTimesSentence([])).toBe(null);
    expect(coffeeTimesSentence([werktags])).toBe("Feste Kaffeezeit: werktags um 9:30 Uhr");
  });

  it("prüft die Eingabe: Wochentage, 5-Minuten-Schritte, Höchstzahl", () => {
    expect(CoffeeTimesInputSchema.safeParse({ times: [{ weekdays: [3, 1, 3], start_minute: 570 }] }).success).toBe(true);
    expect(CoffeeTimesInputSchema.parse({ times: [{ weekdays: [3, 1, 3], start_minute: 570 }] }).times[0]!.weekdays).toEqual([1, 3]);
    expect(CoffeeTimesInputSchema.safeParse({ times: [{ weekdays: [], start_minute: 570 }] }).success).toBe(false);
    expect(CoffeeTimesInputSchema.safeParse({ times: [{ weekdays: [8], start_minute: 570 }] }).success).toBe(false);
    expect(CoffeeTimesInputSchema.safeParse({ times: [{ weekdays: [1], start_minute: 571 }] }).success).toBe(false);
    const eleven = Array.from({ length: 11 }, (_, i) => ({ weekdays: [1], start_minute: i * 5 }));
    expect(CoffeeTimesInputSchema.safeParse({ times: eleven }).success).toBe(false);
  });

  it("behält beim Speichern unveränderte Einträge und vergibt neue Kennungen für geänderte", () => {
    let n = 0;
    const merged = mergeCoffeeTimes(
      [werktags],
      [
        { id: "a1", weekdays: [1, 2, 3, 4, 5], start_minute: 570 },
        { weekdays: [5], start_minute: 900 },
        { weekdays: [5], start_minute: 900 },
      ],
      now,
      () => `neu${++n}`,
    );
    expect(merged).toHaveLength(2);
    expect(merged[0]).toEqual(werktags);
    expect(merged[1]).toMatchObject({ id: "neu1", weekdays: [5], start_minute: 900 });

    const changed = mergeCoffeeTimes([werktags], [{ id: "a1", weekdays: [1, 2, 3, 4, 5], start_minute: 600 }], now, () => "neu");
    expect(changed[0]!.id).toBe("neu");
  });

  it("liest gespeicherte Zeiten tolerant", () => {
    expect(parseCoffeeTimes([werktags, { id: "x" }, "kaputt", null])).toEqual([werktags]);
    expect(parseCoffeeTimes(undefined)).toEqual([]);
  });
});

describe("Kalenderabo", () => {
  it("erster Termin: der erste passende Tag ab dem Anlegen", () => {
    // Angelegt Mittwoch, 16.12.2026: werktags beginnt am selben Tag, samstags am 19.12.
    expect(firstOccurrence([1, 2, 3, 4, 5], new Date("2026-12-16T08:00:00Z"))).toEqual({ year: 2026, month: 12, day: 16 });
    expect(firstOccurrence([6], new Date("2026-12-16T08:00:00Z"))).toEqual({ year: 2026, month: 12, day: 19 });
    expect(firstOccurrence([1], new Date("2026-12-31T23:30:00Z"))).toEqual({ year: 2027, month: 1, day: 4 });
  });

  it("schreibt je Kaffeezeit einen Wochentermin mit Erinnerung", () => {
    const ics = buildFeedIcs({
      groupName: "Büro 2. OG; Küche",
      groupSlug: "H3K7QP",
      url: "https://www.kaffeekumpel.eu/g/H3K7QP",
      times: [werktags],
      fallbackSlot: { weekday: 2, start_minute: 600, count: 9 },
      now,
    });
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    const flat = ics.replace(/\r\n /g, "");
    expect(flat).toContain("X-WR-CALNAME:Kaffeerunde Büro 2. OG\\; Küche");
    expect(flat).toContain("UID:kaffeezeit-H3K7QP-a1@kaffeekumpel.eu");
    expect(flat).toContain("DTSTART;TZID=Europe/Berlin:20261216T093000");
    expect(flat).toContain("RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR");
    expect(flat).toContain("TRIGGER:-PT5M");
    // Feste Zeiten gewinnen: die übliche Zeit steht dann nicht zusätzlich drin.
    expect(flat.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    for (const line of ics.split("\r\n")) expect(line.length).toBeLessThanOrEqual(62);
  });

  it("ohne feste Zeiten: die übliche Kaffeezeit; ohne beides ein leerer, gültiger Kalender", () => {
    const usual = buildFeedIcs({
      groupName: "WG",
      groupSlug: "H3K7QP",
      url: "https://www.kaffeekumpel.eu/g/H3K7QP",
      times: [],
      fallbackSlot: { weekday: 2, start_minute: 600, count: 9 },
      now,
    });
    expect(usual).toContain("RRULE:FREQ=WEEKLY;BYDAY=TU");
    expect(usual).toContain("DTSTART;TZID=Europe/Berlin:20261222T100000");
    const empty = buildFeedIcs({ groupName: "WG", groupSlug: "H3K7QP", url: "https://x", times: [], fallbackSlot: null, now });
    expect(empty).not.toContain("BEGIN:VEVENT");
    expect(empty).toContain("END:VCALENDAR");
  });

  it("geheimer Link: stabil je Kasse, nicht übertragbar, ohne Servergeheimnis kein Link", () => {
    const a = feedToken("group-a", "geheim-geheim-geheim");
    expect(a).toHaveLength(24);
    expect(a).toBe(feedToken("group-a", "geheim-geheim-geheim"));
    expect(a).not.toBe(feedToken("group-b", "geheim-geheim-geheim"));
    expect(a).not.toBe(feedToken("group-a", "anderes-geheimnis"));
    expect(isValidFeedToken("group-a", a, "geheim-geheim-geheim")).toBe(true);
    expect(isValidFeedToken("group-b", a, "geheim-geheim-geheim")).toBe(false);
    expect(isValidFeedToken("group-a", "zu-kurz", "geheim-geheim-geheim")).toBe(false);
    expect(() => feedToken("group-a", "")).toThrow();
  });

  it("Adressen: https zum Kopieren, webcal für den Abo-Dialog, Google mit kodierter Adresse", () => {
    const links = calendarLinks("H3K7QP", "group-a", { VERCEL_ENV: "production", SESSION_SECRET: "geheim-geheim-geheim" });
    const token = feedToken("group-a", "geheim-geheim-geheim");
    expect(links.https_url).toBe(`https://www.kaffeekumpel.eu/api/cal/H3K7QP/${token}.ics`);
    expect(links.webcal_url).toBe(`webcal://www.kaffeekumpel.eu/api/cal/H3K7QP/${token}.ics`);
    expect(links.google_url).toBe(`https://calendar.google.com/calendar/render?cid=${encodeURIComponent(links.webcal_url)}`);
  });
});
