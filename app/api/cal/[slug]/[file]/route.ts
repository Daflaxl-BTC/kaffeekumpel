import { supabaseService } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/site";
import { loadEventsAfter } from "@/lib/api/events-load";
import type { GroupRow } from "@/lib/api/types";
import { buildFeedIcs } from "@/lib/calendar/feed";
import { parseCoffeeTimes } from "@/lib/calendar/times";
import { isValidFeedToken } from "@/lib/calendar/token";
import { planCoffeeTimes, PLANNER_WINDOW_DAYS } from "@/lib/insights/planner";

export const runtime = "nodejs";

const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/**
 * GET /api/cal/:slug/:token.ics → Kalenderabo einer Kasse.
 *
 * Bewusst ohne Anmeldung: Kalenderprogramme schicken weder Cookie noch Token.
 * Der geheime Teil der Adresse ist der Schlüssel. Falscher Schlüssel und
 * unbekannte Kasse sehen gleich aus (404).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; file: string }> }) {
  const { slug, file } = await params;
  const token = file.endsWith(".ics") ? file.slice(0, -4) : file;
  if (!/^[A-Za-z0-9]{6}$/.test(slug) || !/^[A-Za-z0-9_-]{16,64}$/.test(token)) return notFound();

  const sb = supabaseService();
  const { data } = await sb.from("groups").select("*").eq("slug", slug.toUpperCase()).maybeSingle();
  const group = data as GroupRow | null;
  if (!group || !isValidFeedToken(group.id, token)) return notFound();

  const now = new Date();
  const times = parseCoffeeTimes(group.coffee_times);

  // Die übliche Kaffeezeit brauchen wir nur, solange niemand feste Zeiten eingetragen hat.
  let fallbackSlot = null;
  if (times.length === 0) {
    const since = new Date(now.getTime() - PLANNER_WINDOW_DAYS * 86_400_000).toISOString();
    const { events } = await loadEventsAfter(sb, group.id, since);
    fallbackSlot = planCoffeeTimes(events, now).best;
  }

  const ics = buildFeedIcs({
    groupName: group.name,
    groupSlug: group.slug,
    url: `${siteUrl()}/g/${group.slug}`,
    times,
    fallbackSlot,
    now,
  });

  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="kaffeezeiten-${group.slug}.ics"`,
      // Kurz zwischenspeichern: Kalender fragen ohnehin nur alle paar Stunden nach.
      "Cache-Control": "public, max-age=300",
      "X-Robots-Tag": "noindex",
    },
  });
}
