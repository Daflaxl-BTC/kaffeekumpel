/**
 * Minimale "Session" für Kaffeekumpel.
 *
 * Statt Magic-Link/OAuth: Wir packen `{ group_id, slug, member_id }` in ein
 * HS256-JWT (via `jose`), signieren mit SESSION_SECRET und legen es als
 * HttpOnly-Cookie ab, eines je Kasse. SameSite=Lax, damit QR→Scan→Beitreten
 * auf demselben Gerät funktioniert.
 *
 * Das JWT ist scoped auf den Slug — wer das Cookie auf Gruppe A klaut, kann
 * nicht Gruppe B manipulieren. Laufzeit und Cookienamen: lib/auth/session-token.ts.
 */

import { cookies } from "next/headers";
import {
  LAST_SESSION_COOKIE,
  sessionCookieName,
  sessionCookieOptions,
  signSession,
  verifySessionToken,
  type SessionPayload,
} from "@/lib/auth/session-token";

export { signSession };
export type { SessionPayload };

export async function verifySession(
  token: string,
  expectedSlug?: string,
  opts: { app?: boolean } = {},
): Promise<SessionPayload | null> {
  return (await verifySessionToken(token, expectedSlug, opts))?.session ?? null;
}

export async function setSessionCookie(payload: SessionPayload): Promise<void> {
  const token = await signSession(payload);
  const cookieStore = await cookies();
  const own = sessionCookieName(payload.slug);
  if (own) cookieStore.set(own, token, sessionCookieOptions());
  cookieStore.set(LAST_SESSION_COOKIE, token, sessionCookieOptions());
}

/**
 * Anmeldung aus dem Cookie. Mit `expectedSlug` die dieser Kasse, sonst die der
 * zuletzt betretenen; gibt es die nicht mehr, irgendeine gültige.
 */
export async function readSessionCookie(expectedSlug?: string): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  if (expectedSlug) {
    const own = sessionCookieName(expectedSlug);
    for (const name of [own, LAST_SESSION_COOKIE]) {
      const token = name ? cookieStore.get(name)?.value : undefined;
      const session = token ? await verifySession(token, expectedSlug) : null;
      if (session) return session;
    }
    return null;
  }
  const last = cookieStore.get(LAST_SESSION_COOKIE)?.value;
  const session = last ? await verifySession(last) : null;
  if (session) return session;
  for (const c of cookieStore.getAll()) {
    if (!c.name.startsWith(`${LAST_SESSION_COOKIE}_`)) continue;
    const other = await verifySession(c.value);
    if (other) return other;
  }
  return null;
}

/** Meldet dieses Gerät von einer Kasse ab. Andere Kassen bleiben angemeldet. */
export async function clearSessionCookie(slug: string): Promise<void> {
  const cookieStore = await cookies();
  const own = sessionCookieName(slug);
  if (own) cookieStore.delete(own);
  const last = cookieStore.get(LAST_SESSION_COOKIE)?.value;
  if (last && (await verifySession(last, slug))) cookieStore.delete(LAST_SESSION_COOKIE);
}
