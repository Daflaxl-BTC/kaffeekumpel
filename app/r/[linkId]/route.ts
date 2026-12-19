/**
 * GET /r/<linkId> → zählt den Klick und leitet zur Händlerseite weiter (SPEC 2.7).
 *
 * Gezählt wird ohne Personenbezug: nur link_id und Zeitpunkt. Kein Cookie,
 * keine IP-Adresse, kein User-Agent, keine Kasse, kein Mitglied.
 * Ziele kommen ausschließlich aus dem festen Katalog (kein offener Redirect).
 */

import { NextResponse } from "next/server";
import { linkChannel, resolveAffiliateLink, type AffiliateEnv } from "@/lib/affiliate";
import { supabaseService } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ linkId: string }> }) {
  const { linkId } = await params;
  const channel = linkChannel(new URL(req.url).searchParams.get("via"));
  const link = resolveAffiliateLink(linkId, process.env as AffiliateEnv, channel);
  if (!link) {
    return NextResponse.redirect(new URL("/", req.url), { status: 302 });
  }

  try {
    const { error } = await supabaseService().from("affiliate_clicks").insert({ link_id: link.id });
    if (error) console.warn("[r] Klick nicht gezählt:", error.code ?? error.message);
  } catch (err) {
    // Zählen ist Nebensache: Die Weiterleitung funktioniert auch ohne Tabelle oder Datenbank.
    console.warn("[r] Klick nicht gezählt:", err instanceof Error ? err.message : err);
  }

  return new NextResponse(null, {
    status: 302,
    headers: {
      Location: link.url,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
