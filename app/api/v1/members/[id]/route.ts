import { requireSession, jsonOk, jsonError, ApiError, readJson } from "@/lib/api/http";
import { saveProfileCore, ProfileSchema } from "@/lib/api/profile";
import { leaveGroupCore } from "@/lib/api/leave";

export const runtime = "nodejs";

/** PATCH /api/v1/members/:id → Profil aktualisieren (nur eigenes Mitglied) */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const session = await requireSession(req);
    if (id !== session.member_id) {
      throw new ApiError(403, "forbidden", "Nur das eigene Profil darf geändert werden");
    }
    const body = await readJson(req);
    const input = ProfileSchema.parse(body);
    const result = await saveProfileCore(session, input);
    return jsonOk(result);
  } catch (err) {
    return jsonError(err);
  }
}

/**
 * DELETE /api/v1/members/:id → Kasse verlassen und eigene Daten löschen (nur eigenes Mitglied).
 * Danach ist das Token ungültig.
 */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const session = await requireSession(req);
    if (id !== session.member_id) {
      throw new ApiError(403, "forbidden", "Nur das eigene Mitglied darf die Kasse verlassen");
    }
    return jsonOk(await leaveGroupCore(session));
  } catch (err) {
    return jsonError(err);
  }
}
