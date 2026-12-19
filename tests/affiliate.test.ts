import { describe, it, expect } from "vitest";
import {
  AMAZON_DISCLOSURE,
  SPONSORED_REL,
  amazonDisclosureRequired,
  getPublicRecommendations,
  getRecommendationsFor,
  linkChannel,
  resolveAffiliateLink,
} from "../lib/affiliate";
import { buildTips, MAX_TIPS } from "../lib/tips";
import type { ApiTask } from "../lib/bounty/types";
import type { BeanForecast } from "../lib/insights/forecast";

const NONE = {};
const BOTH = { AWIN_AFFILIATE_ID: "123456", AMAZON_PARTNER_TAG: "kaffeekumpel-21" };

describe("Partnerlinks", () => {
  it("ohne IDs: direkter Link, nicht als Werbung markiert", () => {
    const link = resolveAffiliateLink("bohnen-roastmarket", NONE);
    expect(link).toEqual({
      id: "bohnen-roastmarket",
      partner: "roastmarket",
      url: "https://www.roastmarket.de/kaffee/kaffeebohnen.html",
      tracked: false,
    });
    expect(getPublicRecommendations(NONE).every((r) => !r.sponsored && r.rel === "noopener")).toBe(true);
    expect(amazonDisclosureRequired(getPublicRecommendations(NONE))).toBe(false);
  });

  it("roastmarket über Awin: Zieladresse steckt kodiert in ued", () => {
    const link = resolveAffiliateLink("bohnen-roastmarket", BOTH);
    expect(link?.tracked).toBe(true);
    expect(link?.url).toBe(
      "https://www.awin1.com/cread.php?awinmid=16916&awinaffid=123456&ued=https%3A%2F%2Fwww.roastmarket.de%2Fkaffee%2Fkaffeebohnen.html",
    );
  });

  it("Amazon: tag wird an die Suchadresse gehängt", () => {
    const link = resolveAffiliateLink("entkalker-amazon", BOTH);
    expect(link?.tracked).toBe(true);
    const u = new URL(link!.url);
    expect(u.origin).toBe("https://www.amazon.de");
    expect(u.searchParams.get("tag")).toBe("kaffeekumpel-21");
    expect(u.searchParams.get("k")).toBe("entkalker kaffeevollautomat");
  });

  it("nur eine ID gesetzt: nur dieser Partner wird getrackt", () => {
    const recs = getPublicRecommendations({ AMAZON_PARTNER_TAG: "kaffeekumpel-21" });
    expect(recs.filter((r) => r.partner === "amazon").every((r) => r.sponsored && r.rel === SPONSORED_REL)).toBe(true);
    expect(recs.filter((r) => r.partner === "roastmarket").every((r) => !r.sponsored)).toBe(true);
    expect(amazonDisclosureRequired(recs)).toBe(true);
    expect(AMAZON_DISCLOSURE).toBe("Als Amazon-Partner verdiene ich an qualifizierten Verkäufen.");
  });

  it("kaputte IDs gelten als nicht gesetzt (keine Injektion in die Adresse)", () => {
    expect(resolveAffiliateLink("bohnen-roastmarket", { AWIN_AFFILIATE_ID: "12&x=1" })?.tracked).toBe(false);
    expect(resolveAffiliateLink("entkalker-amazon", { AMAZON_PARTNER_TAG: "a b" })?.tracked).toBe(false);
    expect(resolveAffiliateLink("entkalker-amazon", { AMAZON_PARTNER_TAG: "  " })?.tracked).toBe(false);
  });

  it("unbekannte oder manipulierte Link-IDs lösen nichts aus", () => {
    expect(resolveAffiliateLink("gibt-es-nicht", BOTH)).toBeNull();
    expect(resolveAffiliateLink("https://evil.example", BOTH)).toBeNull();
    expect(resolveAffiliateLink("../x", BOTH)).toBeNull();
    expect(resolveAffiliateLink("", BOTH)).toBeNull();
  });

  it("Katalog: alle vier Kategorien, nur Kategorie- oder Suchseiten der beiden Händler, interne Zähl-Links", () => {
    const recs = getPublicRecommendations(NONE);
    expect(new Set(recs.map((r) => r.category))).toEqual(
      new Set(["beans", "cleaning_tabs", "descaler", "milk_cleaner"]),
    );
    expect(new Set(recs.map((r) => r.id)).size).toBe(recs.length);
    for (const r of recs) {
      expect(r.href).toBe(`/r/${r.id}`);
      const target = new URL(resolveAffiliateLink(r.id, NONE)!.url);
      expect(["www.roastmarket.de", "www.amazon.de"]).toContain(target.hostname);
      if (target.hostname === "www.amazon.de") expect(target.pathname).toBe("/s");
      // keine Preise, keine Gedankenstriche in Texten
      expect(`${r.title} ${r.description}`).not.toMatch(/[€—–]/);
    }
    expect(getRecommendationsFor("descaler", NONE).map((r) => r.id)).toEqual(["entkalker-amazon"]);
  });
});

describe("Tipp-Karten", () => {
  const task = (kind: ApiTask["kind"], state: ApiTask["state"]): ApiTask => ({
    id: `t-${kind}`,
    kind,
    title: kind,
    state,
    due_at: "2026-12-01T00:00:00.000Z",
    reward_cups: 2,
    reward_max_cups: 6,
    reward_cents: 80,
    next_raise_at: null,
    claimed_by: null,
    claimed_until: null,
    assigned_to: null,
    last_done_at: null,
    last_done_by: null,
    reward_base_cups: 2,
    assign_at: null,
    interval_hours: 168,
  });
  const lowBeans: BeanForecast = {
    status: "low",
    days_left: 4,
    remaining_grams: 300,
    last_purchase_at: "2026-12-01T00:00:00.000Z",
    cups_last_14d: 120,
    assumed_package: true,
  };
  const base = {
    appUrl: "https://kaffeekumpel.eu/",
    slug: "H3K7QP",
    tasks: [] as ApiTask[],
    forecast: null,
    bestSlot: null,
    impulse: null,
    recommendations: getPublicRecommendations(BOTH),
  };

  it("ohne Anlass keine Karten, insbesondere keine Empfehlungen", () => {
    expect(buildTips(base)).toEqual([]);
    expect(buildTips({ ...base, tasks: [task("weekly", "idle"), task("descale", "idle")] })).toEqual([]);
  });

  it("Bohnen knapp: Prognose plus gekennzeichnete Empfehlung über /r/", () => {
    const tips = buildTips({ ...base, forecast: lowBeans });
    expect(tips.map((t) => t.id)).toEqual(["beans_low", "affiliate_beans"]);
    expect(tips[0]).toMatchObject({ kind: "forecast", body: "Bohnen reichen noch etwa 4 Tage.", sponsored: false });
    expect(tips[1]).toMatchObject({
      kind: "affiliate",
      cta_url: "https://kaffeekumpel.eu/r/bohnen-roastmarket",
      cta_label: "Bei roastmarket ansehen",
      sponsored: true,
    });
  });

  it("ohne Partner-ID bleibt die Empfehlung, aber ohne Werbekennzeichnung", () => {
    const tips = buildTips({ ...base, forecast: lowBeans, recommendations: getPublicRecommendations(NONE) });
    expect(tips.find((t) => t.id === "affiliate_beans")?.sponsored).toBe(false);
  });

  it("Entkalken und Reinigen fällig: Pflegehinweis und passende Empfehlungen", () => {
    const tips = buildTips({ ...base, tasks: [task("descale", "open"), task("weekly", "assigned")] });
    expect(tips.map((t) => t.id)).toEqual(["care_descale", "affiliate_descaler", "affiliate_cleaning_tabs"]);
    expect(tips[0]!.body).toContain("Anleitung des Herstellers");
    // Amazon-Pflichtsatz hängt an getrackten Amazon-Karten, sonst nirgends
    expect(tips[0]!.disclosure).toBeNull();
    expect(tips[1]!.disclosure).toBe("Als Amazon-Partner verdiene ich an qualifizierten Verkäufen.");
    const ohneTag = buildTips({
      ...base,
      tasks: [task("descale", "open")],
      recommendations: getPublicRecommendations(NONE),
    });
    expect(ohneTag.every((t) => t.disclosure === null && !t.sponsored)).toBe(true);
  });

  it("Planer und Tagesimpuls", () => {
    const tips = buildTips({
      ...base,
      impulse: "Ruhiger Vormittag, die Maschine ist bereit.",
      bestSlot: { weekday: 2, start_minute: 570, count: 5 },
    });
    expect(tips[0]).toMatchObject({ id: "impulse", kind: "impulse" });
    expect(tips[1]).toMatchObject({
      id: "coffee_time",
      kind: "planner",
      body: "Eure übliche Kaffeezeit: dienstags gegen 9:30",
      cta_url: "https://kaffeekumpel.eu/api/v1/groups/H3K7QP/planner.ics",
    });
  });

  it("höchstens fünf Karten, keine Gedankenstriche, kein Anreiz für Klicks", () => {
    const tips = buildTips({
      ...base,
      impulse: "Heute läuft es rund.",
      forecast: lowBeans,
      tasks: [task("descale", "open"), task("weekly", "open")],
      bestSlot: { weekday: 1, start_minute: 600, count: 9 },
    });
    expect(tips.length).toBeLessThanOrEqual(MAX_TIPS);
    for (const t of tips) {
      expect(`${t.title} ${t.body} ${t.cta_label ?? ""}`).not.toMatch(/[—–]/);
      expect(`${t.title} ${t.body}`.toLowerCase()).not.toMatch(/freitasse|prämie|dankeschön|gutschrift/);
    }
  });
});

describe("Partnerlinks in der iOS-App", () => {
  const TAG = { AWIN_AFFILIATE_ID: "123456", AMAZON_PARTNER_TAG: "kaffeekumpel-21" };

  it("Amazon in der App ohne Freigabe: kein Tag, keine Werbekennzeichnung", () => {
    const link = resolveAffiliateLink("entkalker-amazon", TAG, "app");
    expect(link?.tracked).toBe(false);
    expect(new URL(link!.url).searchParams.get("tag")).toBeNull();
    const recs = getPublicRecommendations(TAG, "app").filter((r) => r.partner === "amazon");
    expect(recs.every((r) => !r.sponsored && r.rel === "noopener")).toBe(true);
    expect(amazonDisclosureRequired(recs)).toBe(false);
  });

  it("Amazon in der App nach Freigabe: Tag und Pflichtsatz", () => {
    const env = { ...TAG, AMAZON_TAG_IN_APP: "true" };
    expect(new URL(resolveAffiliateLink("entkalker-amazon", env, "app")!.url).searchParams.get("tag")).toBe("kaffeekumpel-21");
    expect(amazonDisclosureRequired(getPublicRecommendations(env, "app"))).toBe(true);
  });

  it("Web bleibt getrackt, Awin auch in der App", () => {
    expect(resolveAffiliateLink("entkalker-amazon", TAG, "web")?.tracked).toBe(true);
    expect(resolveAffiliateLink("entkalker-amazon", TAG)?.tracked).toBe(true);
    expect(resolveAffiliateLink("bohnen-roastmarket", TAG, "app")?.tracked).toBe(true);
  });

  it("App-Links tragen ?via=app, Web-Links nicht", () => {
    expect(getPublicRecommendations(TAG, "app").every((r) => r.href === `/r/${r.id}?via=app`)).toBe(true);
    expect(getPublicRecommendations(TAG).every((r) => r.href === `/r/${r.id}`)).toBe(true);
  });

  it("Kanal aus der Adresse: nur 'app' zählt als App", () => {
    expect(linkChannel("app")).toBe("app");
    expect(linkChannel("APP")).toBe("web");
    expect(linkChannel(null)).toBe("web");
    expect(linkChannel("web")).toBe("web");
  });
});
