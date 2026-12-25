import { beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { z } from "zod";
import { middleware } from "@/middleware";
import {
  APP_TOKEN_MAX_AGE_SECONDS,
  LAST_SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  sessionCookieName,
  shouldRenew,
  signSession,
  verifySessionToken,
} from "@/lib/auth/session-token";
import { formerAlias } from "@/lib/api/member-names";
import { roleChangeBlocker } from "@/lib/api/roles";
import { CreateGroupSchema, JoinSchema } from "@/lib/api/groups";
import { ProfileSchema, buildProfilePatch } from "@/lib/api/profile";
import { INVALID_INPUT_MESSAGE, jsonError } from "@/lib/api/http";
import { calculateBalances, coffeePriceOf } from "@/lib/settlement/calculate";
import { normalizePaypalHandle } from "@/lib/settlement/paypal";
import { forecastSentence, type BeanForecast } from "@/lib/insights/forecast";

const DAY = 24 * 60 * 60 * 1000;
const A = { group_id: "ga", slug: "H3K7QP", member_id: "ma", name: "Anna" };
const B = { group_id: "gb", slug: "ZZ22ZZ", member_id: "mb", name: "Anna" };
const ago = (days: number) => new Date(Date.now() - days * DAY);

beforeAll(() => {
  process.env.SESSION_SECRET = "test-geheimnis-mit-mindestens-32-zeichen";
});

function request(path: string, cookies: Record<string, string> = {}, method = "GET") {
  const cookie = Object.entries(cookies)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
  return new NextRequest(`https://www.kaffeekumpel.eu${path}`, { method, headers: cookie ? { cookie } : {} });
}
const location = (res: Response) => {
  const l = res.headers.get("location");
  return l ? new URL(l).pathname + new URL(l).search : null;
};

describe("Anmeldung: mehrere Kassen in einem Browser", () => {
  it("jede Kasse hat ein eigenes Cookie, ungültige Kürzel keines", () => {
    expect(sessionCookieName("H3K7QP")).toBe("kk_session_H3K7QP");
    expect(sessionCookieName("h3k7qp")).toBeNull();
    expect(sessionCookieName("A;B=C1")).toBeNull();
  });
  it("die zweite Kasse sperrt nicht aus der ersten aus", async () => {
    const cookies = {
      kk_session_H3K7QP: await signSession(A),
      kk_session_ZZ22ZZ: await signSession(B),
      [LAST_SESSION_COOKIE]: await signSession(B),
    };
    expect(location(await middleware(request("/g/H3K7QP", cookies)))).toBeNull();
    expect(location(await middleware(request("/g/ZZ22ZZ", cookies)))).toBeNull();
  });
  it("ein Cookie öffnet nie eine fremde Kasse", async () => {
    const token = await signSession(B);
    const res = await middleware(request("/g/H3K7QP?tap=1", { kk_session_H3K7QP: token, [LAST_SESSION_COOKIE]: token }));
    expect(location(res)).toBe("/g/H3K7QP/join?tap=1");
  });
  it("alte Anmeldungen gelten weiter und ziehen ins eigene Cookie um", async () => {
    const res = await middleware(request("/g/H3K7QP", { [LAST_SESSION_COOKIE]: await signSession(A, ago(30)) }));
    expect(location(res)).toBeNull();
    const moved = res.cookies.get("kk_session_H3K7QP");
    expect((await verifySessionToken(moved!.value, "H3K7QP"))?.session.member_id).toBe("ma");
  });
});

describe("Anmeldung: läuft ab dem letzten Besuch", () => {
  it("erneuert ab einem Tag, nicht bei jedem Aufruf und nicht beim Schreiben", async () => {
    expect(shouldRenew(Math.floor(Date.now() / 1000) - 3600)).toBe(false);
    const old = { kk_session_H3K7QP: await signSession(A, ago(89)) };
    const renewed = (await middleware(request("/g/H3K7QP", old))).cookies.get("kk_session_H3K7QP");
    const v = await verifySessionToken(renewed!.value, "H3K7QP");
    expect(Date.now() / 1000 - v!.issuedAt).toBeLessThan(5);
    expect(renewed!.maxAge).toBe(SESSION_MAX_AGE_SECONDS);
    expect(renewed!.httpOnly).toBe(true);
    expect((await middleware(request("/g/H3K7QP", old, "POST"))).cookies.get("kk_session_H3K7QP")).toBeUndefined();
    const fresh = { kk_session_H3K7QP: await signSession(A) };
    expect((await middleware(request("/g/H3K7QP", fresh))).cookies.get("kk_session_H3K7QP")).toBeUndefined();
  });
  it("Browser nach 90 Tagen ohne Besuch: Beitrittsseite", async () => {
    const res = await middleware(request("/g/H3K7QP", { kk_session_H3K7QP: await signSession(A, ago(91)) }));
    expect(location(res)).toBe("/g/H3K7QP/join");
  });
  it("App-Token gelten 400 Tage ab Ausstellung, danach nicht mehr", async () => {
    expect(APP_TOKEN_MAX_AGE_SECONDS).toBe(400 * 86_400);
    expect(await verifySessionToken(await signSession(A, ago(91)), "H3K7QP")).toBeNull();
    expect(await verifySessionToken(await signSession(A, ago(399)), "H3K7QP", { app: true })).not.toBeNull();
    expect(await verifySessionToken(await signSession(A, ago(401)), "H3K7QP", { app: true })).toBeNull();
  });
  it("fremde Signatur gilt nie", async () => {
    const token = await signSession(A);
    expect(await verifySessionToken(`${token.slice(0, -3)}abc`, "H3K7QP", { app: true })).toBeNull();
  });
});

describe("Kürzel in der Adresse", () => {
  it("leitet kleine und verwechselte Zeichen auf die richtige Schreibweise", async () => {
    expect(location(await middleware(request("/g/h3k7qp/join?tap=1")))).toBe("/g/H3K7QP/join?tap=1");
    expect(location(await middleware(request("/g/ZZ22ZO")))).toBe("/g/ZZ22Z0");
    expect(location(await middleware(request("/g/H3K7QP/join")))).toBeNull();
  });
  it("die Schnittstelle nimmt es genauso an", () => {
    expect(JoinSchema.parse({ slug: "h3k7qp", mode: "new", newName: " Kim " })).toMatchObject({ slug: "H3K7QP", newName: "Kim" });
    expect(JoinSchema.safeParse({ slug: "abc", mode: "new", newName: "Kim" }).success).toBe(false);
  });
});

describe("Namen", () => {
  it("nur Leerzeichen ist kein Name", () => {
    expect(CreateGroupSchema.safeParse({ groupName: "  ", myName: "Anna", coffeePrice: 0.3 }).success).toBe(false);
    expect(JoinSchema.safeParse({ slug: "H3K7QP", mode: "new", newName: "   " }).success).toBe(false);
    expect(ProfileSchema.safeParse({ name: " " }).success).toBe(false);
  });
  it("frühere Mitglieder geben ihren Namen frei", () => {
    expect(formerAlias("Tom", 1)).toBe("Tom (früher)");
    expect(formerAlias("Tom", 3)).toBe("Tom (früher 3)");
    expect(formerAlias("x".repeat(50), 1)).toHaveLength(50);
  });
});

describe("Tassenpreis gehört zur Buchung", () => {
  it("eine Preisänderung verteuert keinen alten Kaffee", () => {
    const events = [
      { member_id: "a", type: "coffee" as const, cost_cents: 30 },
      { member_id: "a", type: "coffee" as const, cost_cents: 60 },
      { member_id: "a", type: "coffee" as const, cost_cents: null },
    ];
    expect(calculateBalances(events, 60, ["a"])).toEqual([{ member_id: "a", balance_cents: -150 }]);
  });
  it("0 Cent ist ein gültiger Preis, Unsinn fällt auf den Kassenpreis zurück", () => {
    expect(coffeePriceOf({ cost_cents: 0 }, 50)).toBe(0);
    expect(coffeePriceOf({ cost_cents: 12.5 }, 50)).toBe(50);
    expect(coffeePriceOf({}, 50)).toBe(50);
  });
});

describe("PayPal.Me-Name", () => {
  it.each([
    ["tomtest", "tomtest"],
    ["@tomtest", "tomtest"],
    ["https://paypal.me/tomtest", "tomtest"],
    ["paypal.me/tomtest/5EUR", "tomtest"],
    ["www.paypal.me/tomtest", "tomtest"],
    ["https://www.paypal.com/paypalme/tomtest", "tomtest"],
    ["https://www.paypal.com/de/paypalme/tomtest?country.x=DE", "tomtest"],
  ])("%s", (input, expected) => {
    expect(normalizePaypalHandle(input)).toBe(expected);
    expect(buildProfilePatch({ name: "Tom", paypalHandle: input }).paypal_handle).toBe(expected);
  });
  it("erklärt den häufigsten Irrtum", () => {
    expect(() => buildProfilePatch({ name: "Tom", paypalHandle: "tom@example.de" })).toThrow(/E-Mail-Adresse/);
    expect(() => buildProfilePatch({ name: "Tom", paypalHandle: "tom-test" })).toThrow(/20 Buchstaben/);
  });
});

describe("Verwaltung teilen", () => {
  it("die letzte Verwaltung bleibt", () => {
    expect(roleChangeBlocker({ id: "a", role: "admin" }, "member", ["a"])).toMatch(/mindestens eine/);
    expect(roleChangeBlocker({ id: "a", role: "admin" }, "member", ["a", "b"])).toBeNull();
    expect(roleChangeBlocker({ id: "b", role: "member" }, "admin", ["a"])).toBeNull();
  });
});

describe("Fehlermeldungen der Schnittstelle", () => {
  it("ein deutscher Satz statt technischer Prüfliste, dazu die Feldnamen", async () => {
    const parsed = z.object({ productName: z.string().min(1) }).safeParse({ productName: "" });
    const res = jsonError(parsed.error);
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "invalid_input", message: INVALID_INPUT_MESSAGE, fields: ["productName"] });
  });
});

describe("Bohnenprognose", () => {
  const f = (days_left: number): BeanForecast => ({
    status: "ok", days_left, remaining_grams: 1000, last_purchase_at: null, cups_last_14d: 1, assumed_package: true,
  });
  it("nennt keine unsinnig genauen Zahlen", () => {
    expect(forecastSentence(f(1750))).toBe("Die Bohnen reichen voraussichtlich länger als zwei Monate.");
    expect(forecastSentence(f(60))).toBe("Bohnen reichen noch etwa 60 Tage.");
  });
});
