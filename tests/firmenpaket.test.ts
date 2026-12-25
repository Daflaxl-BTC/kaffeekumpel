import { beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";
import { signSession, verifySessionToken } from "@/lib/auth/session-token";
import { isCurrentSession, toGroupBlock } from "@/lib/api/context";
import { joinsAreOpen } from "@/lib/api/groups";
import { auditChanges, SettingsSchema } from "@/lib/api/settings";
import { auditSentence } from "@/lib/api/audit";
import { ApiError, MAX_JSON_BYTES, jsonError, readJson } from "@/lib/api/http";
import { summarizeSettlements } from "@/lib/api/past-settlements";
import { centsToDecimalComma, csvCell, toCsv } from "@/lib/csv";
import { officeCleaning, officeEvents, officeRecap, officeSettlement, officeTasks, startOfBerlinDay } from "@/lib/office-mode";
import type { ApiTask } from "@/lib/bounty/types";
import { relativeDayDE } from "@/lib/utils";
import { decideVoid } from "@/lib/void-rules";
import { renderRecapHtml } from "@/lib/recap/template";
import { enrichRecapWithFallbacks } from "@/lib/recap/generate";
import type { EventRow, GroupRow, SettlementSnapshot } from "@/lib/api/types";
import type { RecapInput } from "@/lib/recap/types";

const DAY = 24 * 60 * 60 * 1000;
const A = { group_id: "ga", slug: "H3K7QP", member_id: "ma", name: "Anna", v: 2 };

beforeAll(() => {
  process.env.SESSION_SECRET = "test-geheimnis-mit-mindestens-32-zeichen";
});

const event = (over: Partial<EventRow>): EventRow => ({
  id: "e",
  group_id: "ga",
  member_id: "mb",
  type: "coffee",
  product_id: null,
  cost_cents: 30,
  note: null,
  created_at: "2026-12-23T13:37:42.123Z",
  task_id: null,
  reward_cents: null,
  voided_at: null,
  ...over,
});

describe("Geräte abmelden", () => {
  it("nur der aktuelle Stand gilt, fehlende Angaben zählen als 0", () => {
    expect(isCurrentSession({ v: 2 }, { session_version: 2 })).toBe(true);
    expect(isCurrentSession({ v: 1 }, { session_version: 2 })).toBe(false);
    expect(isCurrentSession({}, { session_version: 0 })).toBe(true);
    expect(isCurrentSession({}, {})).toBe(true);
    expect(isCurrentSession({}, { session_version: 1 })).toBe(false);
  });
  it("der Stand steht im Token", async () => {
    expect((await verifySessionToken(await signSession(A)))?.session.v).toBe(2);
    const { v: _v, ...old } = A;
    void _v;
    expect((await verifySessionToken(await signSession(old)))?.session.v).toBe(0);
  });
  it("Erneuern belebt eine abgemeldete Sitzung nicht wieder: Der alte Stand wandert mit", async () => {
    const token = await signSession({ ...A, v: 1 }, new Date(Date.now() - 5 * DAY));
    const res = await middleware(
      new NextRequest("https://www.kaffeekumpel.eu/g/H3K7QP", { headers: { cookie: `kk_session_H3K7QP=${token}` } }),
    );
    const fresh = res.cookies.get("kk_session_H3K7QP")?.value;
    expect(fresh).toBeTruthy();
    expect((await verifySessionToken(fresh!, "H3K7QP"))?.session.v).toBe(1);
  });
});

describe("Büro-Modus: Verlauf", () => {
  const from = "2026-12-01T09:00:00.000Z";
  it("fremde Kaffees fehlen, eigene bleiben unverändert", () => {
    const mine = event({ id: "1", member_id: "ma" });
    const out = officeEvents([mine, event({ id: "2" })], "ma", from);
    expect(out).toEqual([mine]);
  });
  it("fremde Einkäufe behalten den Tag, verlieren die Uhrzeit", () => {
    const [e] = officeEvents([event({ type: "purchase" })], "ma", from);
    expect(e!.created_at).toBe("2026-12-22T23:00:00.000Z"); // 23. Dezember, 0 Uhr in Berlin
  });
  it("der Tagesbeginn stimmt auch kurz nach Mitternacht und im Sommer", () => {
    expect(startOfBerlinDay("2026-12-23T23:30:00.500Z").toISOString()).toBe("2026-12-23T23:00:00.000Z");
    expect(startOfBerlinDay("2026-07-10T22:15:00.000Z").toISOString()).toBe("2026-07-10T22:00:00.000Z");
  });
  it("auch an den Tagen der Zeitumstellung ist es Mitternacht desselben Tages", () => {
    expect(startOfBerlinDay("2027-03-28T10:00:00Z").toISOString()).toBe("2027-03-27T23:00:00.000Z");
    expect(startOfBerlinDay("2027-10-31T11:00:00Z").toISOString()).toBe("2027-10-30T22:00:00.000Z");
    for (let h = 0; h < 24 * 400; h += 7) {
      const at = new Date(Date.UTC(2026, 11, 1, h, 13));
      const s = startOfBerlinDay(at.toISOString());
      expect(s.toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin" })).toBe("00:00:00");
      expect(s.toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" })).toBe(at.toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }));
    }
  });
  it("am Tag der Abrechnung bleibt eine spätere Buchung stornierbar, eine frühere nicht", () => {
    const covered = "2026-12-23T10:00:00.000Z";
    const later = officeEvents([event({ type: "purchase", created_at: "2026-12-23T15:00:00.000Z" })], "ma", covered)[0]!;
    const earlier = officeEvents([event({ type: "purchase", created_at: "2026-12-23T08:00:00.000Z" })], "ma", covered)[0]!;
    const admin = { id: "ma", role: "admin" };
    expect(decideVoid({ ...later, voided_at: null }, admin, new Date(covered)).allowed).toBe(true);
    expect(decideVoid({ ...earlier, voided_at: null }, admin, new Date(covered)).allowed).toBe(false);
    expect(later.created_at).not.toContain("15:00");
  });
  it("Kaffeerunden sind eine Einladung und behalten ihre Zeit", () => {
    const r = event({ type: "round" });
    expect(officeEvents([r], "ma", from)).toEqual([r]);
  });
  it("die Tagesangabe rechnet in Kalendertagen", () => {
    const now = new Date("2026-12-24T08:00:00Z");
    expect(relativeDayDE(new Date("2026-12-23T23:30:00Z"), now)).toBe("heute");
    expect(relativeDayDE(new Date("2026-12-23T22:30:00Z"), now)).toBe("gestern");
    expect(relativeDayDE(new Date("2026-12-20T10:00:00Z"), now)).toBe("vor 4 Tagen");
  });
});

describe("Büro-Modus: Putzbörse", () => {
  const task = (over: Partial<ApiTask>): ApiTask => ({
    id: "t1",
    kind: "weekly",
    title: "Brühgruppe",
    state: "idle",
    due_at: "2026-12-30T13:37:42.123Z",
    reward_cups: 0,
    reward_max_cups: 6,
    reward_cents: 0,
    next_raise_at: "2026-12-31T13:37:42.123Z",
    claimed_by: null,
    claimed_until: null,
    assigned_to: null,
    last_done_at: "2026-12-23T13:37:42.123Z",
    last_done_by: { member_id: "mb", name: "Tom" },
    reward_base_cups: 2,
    assign_at: "2027-01-01T13:37:42.123Z",
    interval_hours: 168,
    ...over,
  });
  it("die Uhrzeit lässt sich aus keinem Feld zurückrechnen", () => {
    for (const state of ["idle", "open", "assigned", "claimed"] as const) {
      const out = JSON.stringify(officeTasks([task({ state })], "ma"));
      expect(out).not.toContain(":37:42");
      expect(out).toContain('"name":"Tom"');
    }
  });
  it("noch nicht Fälliges liegt nie in der Vergangenheit, Fälliges nie in der Zukunft", () => {
    expect(Date.parse(officeTasks([task({})], "ma")[0]!.due_at)).toBeGreaterThan(Date.parse("2026-12-30T13:37:42Z"));
    expect(Date.parse(officeTasks([task({ state: "open" })], "ma")[0]!.due_at)).toBeLessThan(Date.parse("2026-12-30T13:37:42Z"));
  });
  it("eigenes und nie Erledigtes bleibt genau", () => {
    const mine = task({ last_done_by: { member_id: "ma", name: "Anna" } });
    const never = task({ last_done_at: null, last_done_by: null });
    expect(officeTasks([mine, never], "ma")).toEqual([mine, never]);
  });
  it("Putzplan ebenso", () => {
    const at = new Date("2026-12-23T13:37:42.123Z");
    const by = (id: string) => ({ id, name: "x", created_at: "2026-01-01T00:00:00Z", active: true });
    const status = { next_up: null, last_cleaned_by: by("mb"), last_cleaned_at: at, days_since_last: 2, urgency: "ok" as const };
    expect(officeCleaning(status, "ma").last_cleaned_at?.toISOString()).toBe("2026-12-22T23:00:00.000Z");
    expect(officeCleaning({ ...status, last_cleaned_by: by("ma") }, "ma").last_cleaned_at).toBe(at);
  });
});

describe("Büro-Modus: Abrechnung und Rückblick", () => {
  const view: SettlementSnapshot = {
    covered_from: "2026-12-01T00:00:00.000Z",
    balances: [
      { member_id: "ma", name: "Anna", balance_cents: -300 },
      { member_id: "mb", name: "Tom", balance_cents: 500 },
      { member_id: "mc", name: "Mia", balance_cents: -200 },
    ],
    transfers: [
      { from_member_id: "ma", to_member_id: "mb", amount_cents: 300, from_name: "Anna", to_name: "Tom", paypal_url: null },
      { from_member_id: "mc", to_member_id: "mb", amount_cents: 200, from_name: "Mia", to_name: "Tom", paypal_url: null },
    ],
    open_debts: [
      { id: "d1", from_member_id: "mc", to_member_id: "mb", from_name: "Mia", to_name: "Tom", amount_cents: 100, paypal_url: null, created_at: "" },
    ],
    kasse: { cents: 0, holder_id: null, holder_name: null, after_cents: 0, holder_after_id: null, holder_after_name: null },
    is_admin: false,
  };
  it("einfache Mitglieder sehen nur, was sie betrifft", () => {
    const mine = officeSettlement(view, "ma");
    expect(mine.balances.map((b) => b.name)).toEqual(["Anna"]);
    expect(mine.transfers).toHaveLength(1);
    expect(mine.open_debts).toHaveLength(0);
    expect(JSON.stringify(mine)).not.toContain("Mia");
  });
  it("die Verwaltung sieht alles", () => {
    expect(officeSettlement({ ...view, is_admin: true }, "ma").balances).toHaveLength(3);
  });

  const member = (id: string, name: string, coffees: number) => ({
    id,
    name,
    coffees,
    spend_cents: 700,
    avatar_initial: name[0]!,
    archetype: "steady" as const,
  });
  const recap: RecapInput = {
    group: { name: "Büro", slug: "H3K7QP", coffee_price_cents: 30, currency: "EUR" },
    period: { type: "month", from: "2026-11-01", to: "2026-12-01", label_de: "November 2026", short_label_de: "November" },
    stats: {
      total_coffees: 42,
      total_spend_cents: 1400,
      avg_price_cents: 33,
      top_drinker: member("mb", "Tom", 30),
      top_buyer: member("mb", "Tom", 30),
      peak_day: { date: "2026-11-03", coffees: 7 },
      quietest_streak_days: 2,
    },
    members: [member("ma", "Anna", 12), member("mb", "Tom", 30)],
    transfers: [{ from_name: "Anna", to_name: "Tom", amount_cents: 300, paid: false, paypal_url: null }],
    daily: [{ date: "2026-11-03", coffees: 7 }],
    headline_title: "",
    fun_fact: "",
    qr_data_url: "data:image/png;base64,AA==",
    group_url: "https://www.kaffeekumpel.eu/g/H3K7QP",
  };
  it("im Rückblick taucht niemand sonst mit Namen auf", () => {
    const html = renderRecapHtml(enrichRecapWithFallbacks(officeRecap(recap, "ma")));
    expect(html).toContain("Anna");
    expect(html).toContain("Stärkster Tag");
    expect(html).toContain("3. November");
    expect(html).not.toContain("Tom");
    expect(html).not.toContain("Top-Trinker");
  });
  it("ohne Büro-Modus bleibt der Rückblick wie bisher", () => {
    const html = renderRecapHtml(enrichRecapWithFallbacks(recap));
    expect(html).toContain("Top-Trinker");
    expect(html).toContain("Abrechnungen im Zeitraum");
    expect(html).toContain("Tom");
  });
});

describe("Einstellungen und Protokoll", () => {
  const before = { coffee_price_cents: 30, open_join: false, bounty_enabled: true } as GroupRow;
  it("fehlende Spalten bedeuten: Büro-Modus aus, Beitritt offen", () => {
    const block = toGroupBlock({ ...before, slug: "H3K7QP", name: "x", currency: "EUR", cleaning_interval_days: 7, created_at: "2026-01-01T00:00:00Z", id: "g" });
    expect(block.office_mode).toBe(false);
    expect(block.joins_open).toBe(true);
    expect(joinsAreOpen({ joins_open: false })).toBe(false);
    expect(joinsAreOpen({})).toBe(true);
  });
  it("nur echte Änderungen kommen ins Protokoll", () => {
    expect(auditChanges(before, SettingsSchema.parse({ office_mode: false, joins_open: true, coffee_price_cents: 30 }))).toEqual([]);
    expect(auditChanges(before, { office_mode: true, joins_open: false, coffee_price_cents: 40 })).toEqual([
      { action: "office_mode_on" },
      { action: "joins_closed" },
      { action: "price_changed", details: { from_cents: 30, to_cents: 40 } },
    ]);
  });
  const nameOf = (id: string | null) => ({ ma: "Anna", mb: "Tom" })[id ?? ""] ?? "Ehemaliges Mitglied";
  const s = (action: string, target: string | null = null, details = {}) =>
    auditSentence({ action, actor_member_id: "ma", target_member_id: target, details }, nameOf, "EUR").replace(/\u00a0/g, " ");
  it("Sätze lesen sich, auch bei Unbekanntem", () => {
    expect(s("price_changed", null, { from_cents: 30, to_cents: 45 })).toBe("Anna hat den Tassenpreis von 0,30 € auf 0,45 € geändert.");
    expect(s("devices_signed_out", "ma")).toBe("Anna hat die eigenen Geräte abgemeldet.");
    expect(s("devices_signed_out", "mb")).toBe("Anna hat alle Geräte von Tom abgemeldet.");
    expect(s("settlement_finalized", null, { transfers: 1 })).toContain("1 Überweisung)");
    expect(s("etwas_neues")).toBe("Anna hat etwas an der Kasse geändert.");
    expect(s("member_removed", "weg")).toContain("Ehemaliges Mitglied");
  });
});

describe("Tabellen", () => {
  it("Beträge ohne Gleitkomma, mit Komma", () => {
    expect(centsToDecimalComma(1250)).toBe("12,50");
    expect(centsToDecimalComma(-5)).toBe("-0,05");
    expect(centsToDecimalComma(0)).toBe("0,00");
  });
  it("Namen können keine Formel werden", () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(csvCell("+49 151")).toBe("'+49 151");
    expect(csvCell("@anna")).toBe("'@anna");
    expect(csvCell({ cents: -300 })).toBe("-3,00");
  });
  it("Trennzeichen und Zeilenumbrüche werden eingefasst", () => {
    expect(toCsv(["A", "B"], [["x;y", "a\nb"]])).toBe('\uFEFFA;B\r\n"x;y";"a\nb"\r\n');
  });
  it("Datum in deutscher Zeit", () => {
    expect(csvCell({ iso: "2026-12-31T23:30:00Z" })).toBe("01.01.2027");
    expect(csvCell({ iso: null })).toBe("");
  });
});

describe("Schnittstelle", () => {
  const post = (body: string, headers: Record<string, string> = {}) =>
    new Request("https://x/api", { method: "POST", body, headers });
  it("liest gewöhnliches JSON mit Umlauten", async () => {
    expect(await readJson(post('{"name":"Jörg"}'))).toEqual({ name: "Jörg" });
  });
  it("weist zu große Anfragen ab, auch ohne ehrliche Längenangabe", async () => {
    const big = JSON.stringify({ x: "a".repeat(MAX_JSON_BYTES) });
    await expect(readJson(post(big))).rejects.toMatchObject({ status: 413 });
    await expect(readJson(post("{}", { "content-length": "99999999" }))).rejects.toBeInstanceOf(ApiError);
  });
  it("leerer oder kaputter Körper bleibt ein 400", async () => {
    const err = await readJson(new Request("https://x/api", { method: "POST" })).catch((e) => e);
    expect(jsonError(err).status).toBe(400);
    expect(jsonError(await readJson(post("{")).catch((e) => e)).status).toBe(400);
  });
});

describe("Frühere Abrechnungen", () => {
  it("zählt Überweisungen, Summe und Offenes je Abrechnung", () => {
    const out = summarizeSettlements(
      [
        { id: "s2", finalized_at: "2026-12-01" },
        { id: "s1", finalized_at: "2026-11-01" },
      ],
      [
        { settlement_id: "s1", amount_cents: 300, status: "paid" },
        { settlement_id: "s1", amount_cents: 200, status: "open" },
        { settlement_id: "fremd", amount_cents: 999, status: "open" },
      ],
    );
    expect(out[0]).toMatchObject({ id: "s2", transfers: 0, open: 0 });
    expect(out[1]).toMatchObject({ id: "s1", transfers: 2, total_cents: 500, open: 1 });
  });
});
