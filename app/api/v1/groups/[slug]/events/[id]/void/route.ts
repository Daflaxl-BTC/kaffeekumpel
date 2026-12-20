import { jsonOk, jsonError, requireSession } from "@/lib/api/http";
import { voidEventCore } from "@/lib/api/void";

export const runtime = "nodejs";

/**
 * POST /api/v1/groups/:slug/events/:id/void
 * Storniert eine Buchung im laufenden Zeitraum: eigene Buchungen jedes Mitglied,
 * fremde nur die Verwaltung. Gelöscht wird nichts.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  try {
    const { slug, id } = await params;
    const session = await requireSession(req, slug);
    return jsonOk(await voidEventCore(session, id));
  } catch (err) {
    return jsonError(err);
  }
}
