import { jsonOk, jsonError, requireSession } from "@/lib/api/http";
import { removeMemberCore } from "@/lib/api/void";

export const runtime = "nodejs";

/**
 * DELETE /api/v1/groups/:slug/members/:id (nur Verwaltung)
 * Entfernt ein Mitglied aus der Kasse: stilllegen, E-Mail und PayPal-Name löschen.
 * Die Buchungen bleiben für Abrechnung und Rückblick erhalten.
 */
export async function DELETE(req: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  try {
    const { slug, id } = await params;
    const session = await requireSession(req, slug);
    return jsonOk(await removeMemberCore(session, id));
  } catch (err) {
    return jsonError(err);
  }
}
