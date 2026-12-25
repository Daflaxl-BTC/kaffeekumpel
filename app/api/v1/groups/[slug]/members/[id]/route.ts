import { jsonOk, jsonError, requireSession, readJson } from "@/lib/api/http";
import { setMemberRoleCore } from "@/lib/api/roles";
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

/**
 * PATCH /api/v1/groups/:slug/members/:id { role: "admin" | "member" } (nur Verwaltung)
 * Teilt die Verwaltung oder nimmt sie zurück; mindestens eine Verwaltung bleibt.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  try {
    const { slug, id } = await params;
    const session = await requireSession(req, slug);
    const body = (await readJson(req)) as { role?: unknown } | null;
    return jsonOk(await setMemberRoleCore(session, id, body?.role));
  } catch (err) {
    return jsonError(err);
  }
}
