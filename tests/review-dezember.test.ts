import { describe, expect, it } from "vitest";
import {
  MAX_EVENTS_PER_DAY,
  MAX_EVENTS_PER_MINUTE,
  MAX_PURCHASE_CENTS,
  decideEventBrake,
  purchaseTooHigh,
} from "@/lib/api/events";
import { canOfferVoid, decideVoid } from "@/lib/void-rules";
import { isLiveEvent, normalizeEvent } from "@/lib/api/events-load";
import {
  EMAIL_CODES_GLOBAL_PER_HOUR,
  EMAIL_CODES_PER_ADDRESS_PER_DAY,
  EMAIL_CODES_PER_DAY,
  FAILED_ATTEMPTS_PER_DAY,
  decideEmailBudget,
  escapeLikePattern,
} from "@/lib/auth/access-code";
import { ApiError, GENERIC_ERROR_MESSAGE, publicErrorMessage } from "@/lib/api/http";
import { accessCodeMail } from "@/lib/mail/templates";
import { defaultRecapOption, recapMonths, recapYears } from "@/lib/recap/options";
import { renderRecapHtml } from "@/lib/recap/template";
import type { RecapInput } from "@/lib/recap/types";

describe("Einkauf: Obergrenze 500 €", () => {
  it("lässt 500 € zu und lehnt mehr ab", () => {
    expect(MAX_PURCHASE_CENTS).toBe(50_000);
    expect(purchaseTooHigh(500)).toBe(false);
    expect(purchaseTooHigh(499.99)).toBe(false);
    expect(purchaseTooHigh(500.01)).toBe(true);
    expect(purchaseTooHigh(10_000)).toBe(true);
  });
});

describe("Buchungsbremse", () => {
  it("bremst ab zehn Buchungen in der Minute", () => {
    expect(decideEventBrake(MAX_EVENTS_PER_MINUTE - 1, 0)).toEqual({ allowed: true });
    expect(decideEventBrake(MAX_EVENTS_PER_MINUTE, 0)).toEqual({ allowed: false, reason: "minute" });
  });
  it("bremst ab hundert Buchungen am Tag", () => {
    expect(decideEventBrake(0, MAX_EVENTS_PER_DAY - 1)).toEqual({ allowed: true });
    expect(decideEventBrake(0, MAX_EVENTS_PER_DAY)).toEqual({ allowed: false, reason: "day" });
  });
});

describe("Storno-Regeln", () => {
  const coveredFrom = new Date("2026-12-15T00:00:00Z");
  const own = { member_id: "anna", created_at: "2026-12-18T09:00:00Z", task_id: null, voided_at: null };

  it("erlaubt die eigene Buchung im laufenden Zeitraum", () => {
    expect(decideVoid(own, { id: "anna", role: "member" }, coveredFrom)).toEqual({ allowed: true });
  });
  it("fremde Buchungen nur für die Verwaltung", () => {
    const d = decideVoid(own, { id: "tom", role: "member" }, coveredFrom);
    expect(d.allowed).toBe(false);
    if (!d.allowed) expect(d.status).toBe(403);
    expect(decideVoid(own, { id: "tom", role: "admin" }, coveredFrom)).toEqual({ allowed: true });
  });
  it("nichts Abgerechnetes, nichts doppelt, keine Putzbörse", () => {
    const settled = decideVoid({ ...own, created_at: "2026-12-14T23:59:00Z" }, { id: "anna", role: "admin" }, coveredFrom);
    expect(settled.allowed === false && settled.code).toBe("already_settled");
    const twice = decideVoid({ ...own, voided_at: "2026-12-19T10:00:00Z" }, { id: "anna", role: "admin" }, coveredFrom);
    expect(twice.allowed === false && twice.code).toBe("already_voided");
    const task = decideVoid({ ...own, task_id: "t1" }, { id: "anna", role: "admin" }, coveredFrom);
    expect(task.allowed === false && task.code).toBe("task_event");
  });
  it("Knopf im Verlauf spiegelt die Regeln, ohne Kaffeerunden", () => {
    const viewer = { meId: "anna", isAdmin: false, coveredFrom: coveredFrom.toISOString() };
    expect(canOfferVoid({ ...own, type: "coffee" }, viewer)).toBe(true);
    expect(canOfferVoid({ ...own, type: "round" }, viewer)).toBe(false);
    expect(canOfferVoid({ ...own, member_id: "tom", type: "coffee" }, viewer)).toBe(false);
  });
});

describe("Stornierte Buchungen zählen nicht, bleiben aber erhalten", () => {
  const base = {
    id: "e1",
    group_id: "g",
    member_id: "anna",
    type: "coffee" as const,
    product_id: null,
    cost_cents: null,
    note: null,
    created_at: "2026-12-18T09:00:00Z",
  };
  it("ohne Spalte (Migration offen) gilt alles als gültig", () => {
    const e = normalizeEvent(base);
    expect(e.voided_at).toBeNull();
    expect(isLiveEvent(e)).toBe(true);
  });
  it("mit Storno-Zeitpunkt nicht mehr gültig, voided_by bleibt intern", () => {
    const e = normalizeEvent({ ...base, voided_at: "2026-12-19T10:00:00Z", voided_by: "tom" });
    expect(isLiveEvent(e)).toBe(false);
    expect("voided_by" in e).toBe(false);
  });
});

describe("Tagesbudgets für E-Mail-Codes", () => {
  const ok = { memberDay: 0, failedDay: 0, addressDay: 0, globalHour: 0 };
  it("lässt den Normalfall durch", () => {
    expect(decideEmailBudget(ok)).toEqual({ allowed: true });
  });
  it("greift je Mitglied, nach Fehlversuchen, je Adresse und insgesamt", () => {
    expect(decideEmailBudget({ ...ok, memberDay: EMAIL_CODES_PER_DAY })).toEqual({ allowed: false, reason: "member_day" });
    expect(decideEmailBudget({ ...ok, failedDay: FAILED_ATTEMPTS_PER_DAY })).toEqual({ allowed: false, reason: "failed_day" });
    expect(decideEmailBudget({ ...ok, addressDay: EMAIL_CODES_PER_ADDRESS_PER_DAY })).toEqual({ allowed: false, reason: "address_day" });
    expect(decideEmailBudget({ ...ok, globalHour: EMAIL_CODES_GLOBAL_PER_HOUR })).toEqual({ allowed: false, reason: "global_hour" });
  });
  it("nimmt Unterstriche in Adressen wörtlich", () => {
    expect(escapeLikePattern("max_mustermann@example.de")).toBe("max\\_mustermann@example.de");
    expect(escapeLikePattern("50%@x.de")).toBe("50\\%@x.de");
  });
});

describe("Fehlermeldungen nach außen", () => {
  it("ersetzt interne Texte und behält handgeschriebene", () => {
    expect(publicErrorMessage(new ApiError(500, "db_error", 'relation "events" does not exist'))).toBe(GENERIC_ERROR_MESSAGE);
    expect(publicErrorMessage(new ApiError(503, "settlement_failed", "duplicate key"))).toBe(GENERIC_ERROR_MESSAGE);
    expect(publicErrorMessage(new ApiError(409, "already_voided", "Diese Buchung ist schon storniert."))).toBe(
      "Diese Buchung ist schon storniert.",
    );
  });
});

describe("Code-Mail", () => {
  it("trägt den frei wählbaren Kassennamen nicht im Betreff", () => {
    const mail = accessCodeMail({
      to: "a@example.de",
      memberName: "Anna",
      groupName: "Konto gesperrt, jetzt bestätigen",
      code: "123456",
      link: "https://www.kaffeekumpel.eu/g/ABCDEF/join",
      minutes: 15,
    });
    expect(mail.subject).toBe("123456 ist dein Code für Kaffeekumpel");
    expect(mail.subject).not.toContain("gesperrt");
  });
});

describe("Rückblick: Auswahl ab Gründung", () => {
  const now = new Date("2026-12-20T12:00:00Z");
  it("bietet das laufende Jahr an und keine Jahre vor der Gründung", () => {
    const years = recapYears("2026-04-16T10:00:00Z", now);
    expect(years.map((y) => y.ref)).toEqual(["2026"]);
    expect(years[0]!.label).toBe("2026 (bis heute)");
    expect(defaultRecapOption(years, true).ref).toBe("2026");
    expect(recapYears("2024-03-01T00:00:00Z", now).map((y) => y.ref)).toEqual(["2026", "2025", "2024"]);
  });
  it("Monate ab Gründung, Vorauswahl der letzte volle Monat", () => {
    const months = recapMonths("2026-11-03T08:00:00Z", now);
    expect(months.map((m) => m.ref)).toEqual(["2026-12", "2026-11"]);
    expect(defaultRecapOption(months).ref).toBe("2026-11");
    expect(recapMonths("2020-01-01T00:00:00Z", now)).toHaveLength(13);
  });
});

describe("Rückblick: Abrechnungen statt Neuberechnung", () => {
  const input: RecapInput = {
    group: { name: "Büro", slug: "ABCDEF", coffee_price_cents: 30, currency: "EUR" },
    period: { type: "month", from: "2026-12-01", to: "2027-01-01", label_de: "Dezember 2026", short_label_de: "Dezember" },
    stats: {
      total_coffees: 0,
      total_spend_cents: 0,
      avg_price_cents: 0,
      top_drinker: null,
      top_buyer: null,
      peak_day: null,
      quietest_streak_days: 0,
    },
    members: [],
    transfers: [
      { from_name: "Tom", to_name: "Anna", amount_cents: 420, paid: true, paypal_url: null },
      { from_name: "Mia", to_name: "Anna", amount_cents: 300, paid: false, paypal_url: "https://paypal.me/anna/3,00EUR" },
    ],
    daily: [],
    headline_title: "Titel",
    fun_fact: "Fakt",
    qr_data_url: "data:image/png;base64,",
    group_url: "https://www.kaffeekumpel.eu/g/ABCDEF",
  };
  it("zeigt Bezahltes ohne Zahlungslink und Offenes mit", () => {
    const html = renderRecapHtml(input);
    expect(html).toContain("Abrechnungen im Zeitraum");
    expect(html).toContain("bezahlt");
    expect(html.match(/paypal\.me/g)?.length).toBe(1);
  });
  it("sagt ehrlich, wenn nicht abgerechnet wurde", () => {
    const html = renderRecapHtml({ ...input, transfers: [] });
    expect(html).toContain("In diesem Zeitraum wurde nicht abgerechnet.");
  });
});

describe("Rückblick: Modelltexte säubern", () => {
  it("wirft Selbstkommentare und zweite Zeilen weg", async () => {
    const { cleanModelLine } = await import("@/lib/recap/generate");
    expect(
      cleanModelLine(
        "{{NAME}}, eine Tasse im ersten Monat, genau der Gruppenschnitt. Hinweis: Der Satz ist mit 152 Zeichen ausreichend kurz",
      ),
    ).toBe("{{NAME}}, eine Tasse im ersten Monat, genau der Gruppenschnitt.");
    expect(cleanModelLine("Erste Zeile.\nAnmerkung: zweite Zeile")).toBe("Erste Zeile.");
  });
  it("kürzt abgeschnittene Sätze auf den letzten vollständigen", async () => {
    const { completeSentence } = await import("@/lib/recap/generate");
    expect(completeSentence("Zehn Tassen. Und dann kam der")).toBe("Zehn Tassen.");
    expect(completeSentence("Ganz ohne Ende")).toBe("");
    expect(completeSentence("Alles gut.")).toBe("Alles gut.");
  });
});
