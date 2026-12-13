import { requireSession, jsonError, ApiError } from "@/lib/api/http";
import { supabaseService } from "@/lib/supabase/server";
import { loadGroup } from "@/lib/api/context";
import { appBaseUrl } from "@/lib/api/groups";
import { loadEventsAfter } from "@/lib/api/events-load";
import { buildRoundIcs, planCoffeeTimes, PLANNER_WINDOW_DAYS } from "@/lib/insights/planner";

export const runtime = "nodejs";

/**
 * GET /api/v1/groups/:slug/planner.ics → Kalenderdatei für die übliche Kaffeezeit
 * (wöchentlicher Termin). 404 no_suggestion, wenn es noch zu wenig Daten gibt.
 */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const session = await requireSession(req, slug);
    const group = await loadGroup(session.slug);
    const now = new Date();
    const since = new Date(now.getTime() - PLANNER_WINDOW_DAYS * 86_400_000).toISOString();
    const { events } = await loadEventsAfter(supabaseService(), group.id, since);
    const plan = planCoffeeTimes(events, now);
    if (!plan.best) {
      throw new ApiError(404, "no_suggestion", "Für einen Vorschlag gibt es noch zu wenige Kaffees.");
    }
    const ics = buildRoundIcs({
      slot: plan.best,
      groupName: group.name,
      groupSlug: group.slug,
      url: `${appBaseUrl()}/g/${group.slug}`,
      now,
    });
    return new Response(ics, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="kaffeerunde-${group.slug}.ics"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
