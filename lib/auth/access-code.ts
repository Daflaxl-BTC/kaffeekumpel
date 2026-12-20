/**
 * Zugangscodes für den Wiedereinstieg bestehender Mitglieder.
 *
 * Reine Helfer ohne Datenbank: Code erzeugen, Prüfsumme bilden, E-Mail-Adresse
 * unkenntlich machen, Sendebremse entscheiden. Gespeichert wird nie der Code,
 * nur ein HMAC über Mitglied und Code mit dem Sitzungsgeheimnis.
 */

import { createHmac, randomInt } from "node:crypto";

export const CODE_LENGTH = 6;
/** Per E-Mail verschickte Codes gelten 15 Minuten. */
export const EMAIL_CODE_TTL_SECONDS = 15 * 60;
/** Von der Verwaltung erzeugte Codes gelten 24 Stunden. */
export const ADMIN_CODE_TTL_SECONDS = 24 * 60 * 60;
/** Höchstens so viele E-Mail-Codes je Mitglied und Stunde. */
export const EMAIL_CODES_PER_HOUR = 5;
/** Mindestabstand zwischen zwei E-Mail-Codes für dasselbe Mitglied. */
export const EMAIL_CODE_COOLDOWN_SECONDS = 20;
/** Höchstens so viele Verwaltungscodes je Kasse und Stunde. */
export const ADMIN_CODES_PER_HOUR = 30;

const CODE_RE = /^\d{6}$/;

export function isAccessCode(value: unknown): value is string {
  return typeof value === "string" && CODE_RE.test(value);
}

/** Sechs Ziffern aus dem kryptografischen Zufallsgenerator, führende Nullen bleiben. */
export function generateAccessCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(CODE_LENGTH, "0");
}

function pepper(env: Record<string, string | undefined> = process.env): string {
  const secret = env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET fehlt oder ist zu kurz (min. 32).");
  return secret;
}

/** 64 Hex-Zeichen. Der Code ist an das Mitglied gebunden und passt für niemand anderen. */
export function hashAccessCode(
  memberId: string,
  code: string,
  env: Record<string, string | undefined> = process.env,
): string {
  return createHmac("sha256", pepper(env)).update(`access-code:${memberId}:${code}`).digest("hex");
}

/** "felix@example.de" wird zu "f•••@e•••.de": erkennbar für die Person, nutzlos für Fremde. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at <= 0 || at === email.length - 1) return "•••";
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const dot = domain.lastIndexOf(".");
  const host = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot) : "";
  return `${local.slice(0, 1)}•••@${host.slice(0, 1)}•••${tld}`;
}

export interface SendDecision {
  allowed: boolean;
  /** Sekunden bis zum nächsten erlaubten Versand (nur wenn nicht erlaubt). */
  retry_after_seconds: number;
  reason: "ok" | "cooldown" | "hourly_limit";
}

/**
 * Darf für dieses Mitglied jetzt ein weiterer E-Mail-Code verschickt werden?
 * `recentCreatedAt`: Zeitpunkte der E-Mail-Codes der letzten Stunde.
 */
export function decideEmailSend(recentCreatedAt: readonly string[], now: Date = new Date()): SendDecision {
  const nowMs = now.getTime();
  const hourAgo = nowMs - 60 * 60 * 1000;
  const times = recentCreatedAt
    .map((t) => Date.parse(t))
    .filter((t) => Number.isFinite(t) && t > hourAgo)
    .sort((a, b) => a - b);

  const newest = times[times.length - 1];
  if (newest !== undefined) {
    const wait = EMAIL_CODE_COOLDOWN_SECONDS - Math.floor((nowMs - newest) / 1000);
    if (wait > 0) return { allowed: false, retry_after_seconds: wait, reason: "cooldown" };
  }
  if (times.length >= EMAIL_CODES_PER_HOUR) {
    const oldest = times[times.length - EMAIL_CODES_PER_HOUR]!;
    const wait = Math.max(1, Math.ceil((oldest + 60 * 60 * 1000 - nowMs) / 1000));
    return { allowed: false, retry_after_seconds: wait, reason: "hourly_limit" };
  }
  return { allowed: true, retry_after_seconds: 0, reason: "ok" };
}

// ---------------------------------------------------------------------------
// Tagesbudgets: gegen Raten über Wochen und gegen Mails als Spamschleuder
// ---------------------------------------------------------------------------

/** Höchstens so viele E-Mail-Codes je Mitglied in 24 Stunden. */
export const EMAIL_CODES_PER_DAY = 5;
/** Nach so vielen Fehlversuchen in 24 Stunden gibt es keine E-Mail-Codes mehr, nur noch die Verwaltung hilft. */
export const FAILED_ATTEMPTS_PER_DAY = 15;
/** Höchstens so viele E-Mail-Codes an dieselbe Adresse in 24 Stunden, über alle Mitglieder und Kassen. */
export const EMAIL_CODES_PER_ADDRESS_PER_DAY = 8;
/** Höchstens so viele E-Mail-Codes je Stunde insgesamt. Darüber stimmt etwas nicht. */
export const EMAIL_CODES_GLOBAL_PER_HOUR = 200;

export interface EmailBudgetCounts {
  memberDay: number;
  failedDay: number;
  addressDay: number;
  globalHour: number;
}

export type EmailBudgetDecision =
  | { allowed: true }
  | { allowed: false; reason: "member_day" | "failed_day" | "address_day" | "global_hour" };

/** Reine Entscheidung über die Tagesbudgets. Reihenfolge: das Strengste zuerst. */
export function decideEmailBudget(c: EmailBudgetCounts): EmailBudgetDecision {
  if (c.globalHour >= EMAIL_CODES_GLOBAL_PER_HOUR) return { allowed: false, reason: "global_hour" };
  if (c.failedDay >= FAILED_ATTEMPTS_PER_DAY) return { allowed: false, reason: "failed_day" };
  if (c.memberDay >= EMAIL_CODES_PER_DAY) return { allowed: false, reason: "member_day" };
  if (c.addressDay >= EMAIL_CODES_PER_ADDRESS_PER_DAY) return { allowed: false, reason: "address_day" };
  return { allowed: true };
}

/** Für ilike: Platzhalter in E-Mail-Adressen (vor allem "_") wörtlich nehmen. */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}
