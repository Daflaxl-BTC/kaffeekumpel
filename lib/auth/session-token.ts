/**
 * Sitzungstoken ohne Next-Abhängigkeiten: geteilt von lib/auth/session.ts
 * (Server) und middleware.ts (Edge).
 *
 * Cookies: Jede Kasse hat ihr eigenes Cookie (`kk_session_<KÜRZEL>`). Früher
 * gab es nur `kk_session`; wer im selben Browser eine zweite Kasse öffnete,
 * verlor damit den Zugang zur ersten und kam ohne Code nicht mehr hinein.
 * `kk_session` bleibt als Zeiger auf die zuletzt betretene Kasse (Schilder
 * einrichten) und hält ältere Anmeldungen gültig.
 *
 * Laufzeit: 90 Tage ab dem letzten Besuch. Die Middleware erneuert das Cookie,
 * sobald es älter als einen Tag ist. Wer täglich Kaffee einträgt, wird also
 * nie abgemeldet. Die App kann ihr Token bis Build 10 nicht selbst erneuern,
 * deshalb gilt es dort 400 Tage ab Ausstellung. Beides ist unabhängig von der
 * Mitgliedschaft: Die prüft der Server bei jedem Zugriff.
 */

import { SignJWT, jwtVerify } from "jose";
import { isValidSlug } from "@/lib/slug";

export interface SessionPayload {
  group_id: string;
  slug: string;
  member_id: string;
  name: string;
  /**
   * Stand von members.session_version bei der Anmeldung. Der Server vergleicht ihn bei
   * jedem Zugriff: Nach „Geräte abmelden“ passt er nicht mehr. Fehlt er (Anmeldungen von
   * vor dem Firmenpaket), gilt 0.
   */
  v?: number;
}

const DAY_SECONDS = 24 * 60 * 60;

/** Laufzeit einer Anmeldung im Browser ab dem letzten Besuch. */
export const SESSION_MAX_AGE_SECONDS = 90 * DAY_SECONDS;
/** Laufzeit eines App-Tokens ab Ausstellung. */
export const APP_TOKEN_MAX_AGE_SECONDS = 400 * DAY_SECONDS;
/** Ab diesem Alter stellt die Middleware ein frisches Cookie aus. */
export const SESSION_RENEW_AFTER_SECONDS = DAY_SECONDS;

/** Zuletzt betretene Kasse; bis Dezember 2026 das einzige Sitzungscookie. */
export const LAST_SESSION_COOKIE = "kk_session";

/** Cookie dieser Kasse. null bei ungültigem Kürzel, damit nie fremder Text im Cookienamen landet. */
export function sessionCookieName(slug: string): string | null {
  return isValidSlug(slug) ? `${LAST_SESSION_COOKIE}_${slug}` : null;
}

export function sessionCookieOptions(env: Record<string, string | undefined> = process.env) {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax" as const,
    maxAge: SESSION_MAX_AGE_SECONDS,
    path: "/",
  };
}

function secretKey(env: Record<string, string | undefined> = process.env): Uint8Array {
  const secret = env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    // Keine Details zur Umgebung in der Meldung: Sie kann bis zum Client durchreichen.
    throw new Error("SESSION_SECRET fehlt oder ist zu kurz (mindestens 32 Zeichen).");
  }
  return new TextEncoder().encode(secret);
}

export async function signSession(payload: SessionPayload, now: Date = new Date()): Promise<string> {
  const iat = Math.floor(now.getTime() / 1000);
  // Nur diese Felder: Beim Erneuern dürfen alte Zeitangaben nicht mitwandern, der Stand v aber
  // muss es. Sonst würde das Erneuern eine abgemeldete Sitzung wiederbeleben.
  const { group_id, slug, member_id, name, v } = payload;
  return await new SignJWT({ group_id, slug, member_id, name, v: v ?? 0 })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt(iat)
    .setExpirationTime(iat + SESSION_MAX_AGE_SECONDS)
    .sign(secretKey());
}

export interface VerifiedSession {
  session: SessionPayload;
  /** Ausstellung in Sekunden seit 1970, 0 falls unbekannt. */
  issuedAt: number;
}

/**
 * Prüft Signatur, Laufzeit und Kürzel. `app: true` für Bearer-Token der App
 * (längere Laufzeit, siehe oben).
 */
export async function verifySessionToken(
  token: string,
  expectedSlug?: string,
  opts: { app?: boolean; now?: Date } = {},
): Promise<VerifiedSession | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(), {
      algorithms: ["HS256"],
      currentDate: opts.now,
      clockTolerance: opts.app ? APP_TOKEN_MAX_AGE_SECONDS - SESSION_MAX_AGE_SECONDS : 0,
    });
    const session = payload as unknown as SessionPayload;
    if (expectedSlug && session.slug !== expectedSlug) return null;
    return { session, issuedAt: typeof payload.iat === "number" ? payload.iat : 0 };
  } catch {
    return null;
  }
}

/** Ist das Cookie alt genug, um es zu erneuern? */
export function shouldRenew(issuedAt: number, now: Date = new Date()): boolean {
  return Math.floor(now.getTime() / 1000) - issuedAt >= SESSION_RENEW_AFTER_SECONDS;
}
