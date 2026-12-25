import { NextResponse, type NextRequest } from "next/server";
import { SignJWT } from "jose";
import { ApiError, optionalSession } from "@/lib/api/http";
import { loadMemberContext } from "@/lib/api/context";

/**
 * Gibt ein kurzlebiges JWT (HS256, 1h) zurück, mit dem der Browser-Realtime-
 * Client seinen Channel authentisieren kann. Die events-RLS-Policy liest
 * `app_metadata.group_ids` aus dem JWT und lässt nur Updates passen, die
 * zu einer dieser Gruppen gehören.
 *
 * Auth: Bearer-Token (App) oder Session-Cookie (Web) eines aktiven Mitglieds. Sonst → 401.
 * Ohne SUPABASE_JWT_SECRET → 500.
 *
 * ?slug=<Kürzel>: für welche Kasse. Nötig, seit ein Browser in mehreren Kassen
 * angemeldet sein kann; ohne Angabe gilt die zuletzt betretene.
 *
 * Rate-Limit: 12 Requests pro Minute pro Mitglied (in-memory, Best-Effort pro
 * Lambda-Instanz). Bewusst nicht je IP: Ein Büro teilt sich eine Adresse, und
 * schon das siebte Gerät in der Minute blieb sonst ohne Live-Anzeige. Grobe
 * Lasten je IP bremst die Firewall des Hosters.
 */

export const runtime = "nodejs";

const TOKEN_TTL_SECONDS = 60 * 60; // 1h
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 12;

type Bucket = { count: number; windowStart: number };
const buckets = new Map<string, Bucket>();

function rateLimited(memberId: string): boolean {
  const now = Date.now();
  // Abgelaufene Zähler wegräumen, damit die Liste in langlebigen Instanzen nicht wächst.
  if (buckets.size > 1000) {
    for (const [key, b] of buckets) if (now - b.windowStart > RATE_LIMIT_WINDOW_MS) buckets.delete(key);
  }
  const bucket = buckets.get(memberId);
  if (!bucket || now - bucket.windowStart > RATE_LIMIT_WINDOW_MS) {
    buckets.set(memberId, { count: 1, windowStart: now });
    return false;
  }
  bucket.count += 1;
  return bucket.count > RATE_LIMIT_MAX;
}

function jwtSecret(): Uint8Array {
  const secret = process.env.SUPABASE_JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      "SUPABASE_JWT_SECRET fehlt oder zu kurz. Holen aus Supabase Dashboard → Settings → API → JWT Secret.",
    );
  }
  return new TextEncoder().encode(secret);
}

export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get("slug") ?? undefined;
  const session = await optionalSession(req, slug);
  if (!session) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  if (rateLimited(session.member_id)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": "60" } });
  }
  // Wer die Kasse verlassen hat, bekommt keinen Zugang mehr zum Live-Kanal.
  try {
    const { group } = await loadMemberContext(session);
    // Über den Live-Kanal käme jeder Kaffee mit Person und Uhrzeit beim Browser an. Im
    // Büro-Modus gibt es ihn deshalb nicht; die Ansicht lädt dann einmal je Minute nach.
    if (group.office_mode === true) {
      return NextResponse.json({ error: "office_mode" }, { status: 403 });
    }
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 404)) {
      return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
    }
    throw err;
  }

  let secret: Uint8Array;
  try {
    secret = jwtSecret();
  } catch (err) {
    console.error("[realtime-token] signing secret missing:", err);
    return NextResponse.json({ error: "misconfigured" }, { status: 500 });
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const token = await new SignJWT({
    role: "authenticated",
    app_metadata: { group_ids: [session.group_id] },
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(session.member_id)
    .setAudience("authenticated")
    .setIssuer("supabase")
    .setIssuedAt(nowSec)
    .setExpirationTime(nowSec + TOKEN_TTL_SECONDS)
    .sign(secret);

  return NextResponse.json(
    { token, expires_in: TOKEN_TTL_SECONDS },
    {
      headers: {
        "Cache-Control": "private, no-store",
      },
    },
  );
}
