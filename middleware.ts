import { NextResponse, type NextRequest } from "next/server";
import {
  LAST_SESSION_COOKIE,
  sessionCookieName,
  sessionCookieOptions,
  shouldRenew,
  signSession,
  verifySessionToken,
} from "@/lib/auth/session-token";
import { isValidSlug, normalizeSlug } from "@/lib/slug";

/**
 * Middleware für /g/<Kürzel>:
 *   - Kürzel klein oder mit O/I/L getippt → Weiterleitung auf die richtige Schreibweise
 *   - ohne passendes Session-Cookie → /g/<Kürzel>/join
 *   - Cookie älter als ein Tag → frisches Cookie, damit niemand nach 90 Tagen
 *     mitten im Alltag abgemeldet wird
 *
 * Achtung: Edge-Runtime → kein node:crypto, darum jose (lib/auth/session-token.ts).
 */

const GROUP_PATH_RE = /^\/g\/([^/]+)(\/.*)?$/;
const JOIN_REST_RE = /^\/join\/?$/;

export async function middleware(req: NextRequest) {
  const m = GROUP_PATH_RE.exec(req.nextUrl.pathname);
  if (!m) return NextResponse.next();
  const slug = m[1]!;
  const rest = m[2] ?? "";

  const canonical = normalizeSlug(slug);
  if (canonical !== slug && isValidSlug(canonical)) {
    const url = req.nextUrl.clone();
    url.pathname = `/g/${canonical}${rest}`;
    return NextResponse.redirect(url);
  }

  if (JOIN_REST_RE.test(rest)) return NextResponse.next();

  const ownName = sessionCookieName(slug);
  const ownToken = ownName ? req.cookies.get(ownName)?.value : undefined;
  const own = ownToken ? await verifySessionToken(ownToken, slug) : null;
  // Anmeldungen von vor Dezember 2026 stecken nur im alten, gemeinsamen Cookie.
  const lastToken = own ? undefined : req.cookies.get(LAST_SESSION_COOKIE)?.value;
  const found = own ?? (lastToken ? await verifySessionToken(lastToken, slug) : null);

  if (!found) {
    const joinUrl = req.nextUrl.clone();
    joinUrl.pathname = `/g/${slug}/join`;
    return NextResponse.redirect(joinUrl);
  }

  const res = NextResponse.next();
  // Nur beim Lesen erneuern: „Kasse verlassen“ ist ein POST und löscht das Cookie gerade.
  if (ownName && req.method === "GET" && (!own || shouldRenew(found.issuedAt))) {
    res.cookies.set(ownName, await signSession(found.session), sessionCookieOptions());
  }
  return res;
}

export const config = {
  matcher: ["/g/:slug*"],
};
