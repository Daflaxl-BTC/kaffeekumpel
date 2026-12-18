import { requireSession, jsonError } from "@/lib/api/http";
import { loadGroup } from "@/lib/api/context";
import { calendarLinks } from "@/lib/calendar/token";

export const runtime = "nodejs";

/**
 * GET /api/v1/groups/:slug/planner.ics → alte Adresse der Kalenderdatei.
 *
 * Sie verlangte eine Anmeldung, die ein Kalender nicht mitschickt; Abos darüber
 * schlugen deshalb fehl. Angemeldete Aufrufe leiten wir auf das Kalenderabo um
 * (/api/cal/:slug/:token.ics), das ohne Anmeldung auskommt.
 */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const session = await requireSession(req, slug);
    const group = await loadGroup(session.slug);
    return Response.redirect(calendarLinks(group.slug, group.id).https_url, 302);
  } catch (err) {
    return jsonError(err);
  }
}
