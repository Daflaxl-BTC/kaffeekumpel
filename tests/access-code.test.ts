import { describe, expect, it } from "vitest";
import {
  EMAIL_CODES_PER_HOUR,
  EMAIL_CODE_COOLDOWN_SECONDS,
  decideEmailSend,
  generateAccessCode,
  hashAccessCode,
  isAccessCode,
  maskEmail,
} from "@/lib/auth/access-code";
import { joinNeedsVerification } from "@/lib/api/groups";
import { accessCodeLink } from "@/lib/api/access";
import { accessCodeMail } from "@/lib/mail/templates";
import { mailConfigured, sendMail } from "@/lib/mail/resend";

const ENV = { SESSION_SECRET: "x".repeat(40) };
const MEMBER_A = "11111111-1111-4111-8111-111111111111";
const MEMBER_B = "22222222-2222-4222-8222-222222222222";

describe("Zugangscode", () => {
  it("hat immer sechs Ziffern, auch mit führenden Nullen", () => {
    for (let i = 0; i < 500; i++) {
      expect(isAccessCode(generateAccessCode())).toBe(true);
    }
    expect(isAccessCode("012345")).toBe(true);
    expect(isAccessCode("12345")).toBe(false);
    expect(isAccessCode("1234567")).toBe(false);
    expect(isAccessCode("12a456")).toBe(false);
    expect(isAccessCode(123456)).toBe(false);
  });

  it("bildet eine Prüfsumme, die an das Mitglied gebunden ist", () => {
    const a = hashAccessCode(MEMBER_A, "123456", ENV);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(hashAccessCode(MEMBER_A, "123456", ENV)).toBe(a);
    expect(hashAccessCode(MEMBER_B, "123456", ENV)).not.toBe(a);
    expect(hashAccessCode(MEMBER_A, "123457", ENV)).not.toBe(a);
    expect(hashAccessCode(MEMBER_A, "123456", { SESSION_SECRET: "y".repeat(40) })).not.toBe(a);
    expect(a).not.toContain("123456");
  });

  it("verweigert die Prüfsumme ohne ausreichendes Geheimnis", () => {
    expect(() => hashAccessCode(MEMBER_A, "123456", {})).toThrow();
    expect(() => hashAccessCode(MEMBER_A, "123456", { SESSION_SECRET: "kurz" })).toThrow();
  });
});

describe("maskEmail", () => {
  it("zeigt nur die ersten Zeichen und die Endung", () => {
    expect(maskEmail("felix@example.de")).toBe("f•••@e•••.de");
    expect(maskEmail("a@b.co.uk")).toBe("a•••@b•••.uk");
    expect(maskEmail("name@localhost")).toBe("n•••@l•••");
  });
  it("gibt bei kaputten Adressen nichts preis", () => {
    expect(maskEmail("ohne-at")).toBe("•••");
    expect(maskEmail("@nur-domain.de")).toBe("•••");
    expect(maskEmail("nur-lokal@")).toBe("•••");
  });
});

describe("decideEmailSend", () => {
  const now = new Date("2026-12-19T12:00:00Z");
  const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000).toISOString();

  it("erlaubt den ersten Code", () => {
    expect(decideEmailSend([], now)).toEqual({ allowed: true, retry_after_seconds: 0, reason: "ok" });
  });

  it("bremst direkt nach einem Versand", () => {
    const d = decideEmailSend([ago(5)], now);
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe("cooldown");
    expect(d.retry_after_seconds).toBe(EMAIL_CODE_COOLDOWN_SECONDS - 5);
  });

  it("erlaubt nach der Wartezeit den nächsten", () => {
    expect(decideEmailSend([ago(EMAIL_CODE_COOLDOWN_SECONDS + 1)], now).allowed).toBe(true);
  });

  it("begrenzt die Zahl je Stunde und nennt die Wartezeit", () => {
    const times = Array.from({ length: EMAIL_CODES_PER_HOUR }, (_, i) => ago(600 + i * 60));
    const d = decideEmailSend(times, now);
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe("hourly_limit");
    // Der älteste Code ist 600 s + 4 min alt und fällt nach einer Stunde aus dem Fenster.
    expect(d.retry_after_seconds).toBe(3600 - (600 + (EMAIL_CODES_PER_HOUR - 1) * 60));
  });

  it("zählt Codes nicht mehr, die älter als eine Stunde sind", () => {
    const times = Array.from({ length: EMAIL_CODES_PER_HOUR }, (_, i) => ago(3700 + i));
    expect(decideEmailSend(times, now).allowed).toBe(true);
    expect(decideEmailSend(["kein Datum"], now).allowed).toBe(true);
  });
});

describe("joinNeedsVerification", () => {
  it("verlangt den Code nur bei ausdrücklich geschlossener Kasse", () => {
    expect(joinNeedsVerification({ open_join: false })).toBe(true);
    expect(joinNeedsVerification({ open_join: true })).toBe(false);
  });
  it("bleibt offen, solange die Spalte fehlt (Migration nicht eingespielt)", () => {
    expect(joinNeedsVerification({})).toBe(false);
    expect(joinNeedsVerification({ open_join: null })).toBe(false);
  });
});

describe("E-Mail mit Code", () => {
  const mail = accessCodeMail({
    to: "felix@example.de",
    memberName: "Max <b>",
    groupName: "Büro\r\nBcc: boese@example.com",
    code: "012345",
    link: accessCodeLink("H3K7QP", MEMBER_A, "012345"),
    minutes: 15,
  });

  it("trägt Code und Link in Text und HTML", () => {
    expect(mail.subject.startsWith("012345 ")).toBe(true);
    expect(mail.text).toContain("012345");
    expect(mail.text).toContain(`/g/H3K7QP/join?m=${MEMBER_A}&code=012345`);
    expect(mail.html).toContain("012345");
    expect(mail.html).toContain(`m=${MEMBER_A}&amp;code=012345`);
  });

  it("lässt keine Zeilenumbrüche in den Betreff und kein HTML aus Namen durch", () => {
    expect(mail.subject).not.toMatch(/[\r\n]/);
    expect(mail.html).not.toContain("<b>");
    expect(mail.html).toContain("Max &lt;b&gt;");
  });

  it("kommt ohne Gedankenstriche aus", () => {
    expect(mail.subject + mail.text + mail.html).not.toMatch(/[–—]/);
  });
});

describe("sendMail", () => {
  const message = { to: "felix@example.de", subject: "s", text: "t", html: "<p>t</p>" };

  it("meldet fehlende Einrichtung, ohne etwas zu senden", async () => {
    let called = false;
    const fake = (async () => {
      called = true;
      return new Response("{}");
    }) as typeof fetch;
    expect(mailConfigured({})).toBe(false);
    expect(await sendMail(message, {}, fake)).toEqual({ ok: false, reason: "not_configured" });
    expect(called).toBe(false);
  });

  it("schickt Absender, Empfänger und Inhalt an Resend", async () => {
    const env = { RESEND_API_KEY: "test-key", MAIL_FROM: "Kaffeekumpel <hallo@example.de>" };
    let seen: { url: string; auth: string | null; body: Record<string, unknown> } | null = null;
    const fake = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seen = {
        url: String(input),
        auth: new Headers(init?.headers).get("authorization"),
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      };
      return new Response(JSON.stringify({ id: "abc" }), { status: 200 });
    }) as typeof fetch;
    expect(mailConfigured(env)).toBe(true);
    expect(await sendMail(message, env, fake)).toEqual({ ok: true });
    expect(seen).not.toBeNull();
    expect(seen!.url).toBe("https://api.resend.com/emails");
    expect(seen!.auth).toBe("Bearer test-key");
    expect(seen!.body).toMatchObject({ from: env.MAIL_FROM, to: ["felix@example.de"], subject: "s" });
  });

  it("meldet Ablehnung und Netzfehler, ohne zu werfen", async () => {
    const env = { RESEND_API_KEY: "test-key", MAIL_FROM: "a@example.de" };
    const rejected = (async () =>
      new Response(JSON.stringify({ name: "validation_error" }), { status: 403 })) as typeof fetch;
    const broken = (async () => {
      throw new Error("offline");
    }) as typeof fetch;
    expect(await sendMail(message, env, rejected)).toEqual({ ok: false, reason: "rejected" });
    expect(await sendMail(message, env, broken)).toEqual({ ok: false, reason: "network" });
  });
});
