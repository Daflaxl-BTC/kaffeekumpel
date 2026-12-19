import { createAdminAccessCodeCore } from "@/lib/api/access";
import { jsonOk, jsonError, requireSession } from "@/lib/api/http";

export const runtime = "nodejs";

/**
 * POST /api/v1/groups/:slug/members/:id/access-code (nur Verwaltung)
 * Erzeugt einen Zugangscode, mit dem sich das Mitglied auf einem neuen Gerät anmelden kann.
 * Der Code steht nur in dieser Antwort; gespeichert wird eine Prüfsumme.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  try {
    const { slug, id } = await params;
    const session = await requireSession(req, slug);
    const result = await createAdminAccessCodeCore(session, id);
    return jsonOk({ code: result.code, expires_in: result.expires_in, member: result.member }, 201);
  } catch (err) {
    return jsonError(err);
  }
}
