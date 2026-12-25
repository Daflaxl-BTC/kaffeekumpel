import { jsonOk, jsonError, readJson, requireSession } from "@/lib/api/http";
import { listPublicMembers } from "@/lib/api/groups";
import { addMemberCore } from "@/lib/api/roster";

export const runtime = "nodejs";

/**
 * GET /api/v1/groups/:slug/members → öffentliche Mitgliederliste (ohne PII).
 * Kein Auth nötig: Das ist der Beitrittsbildschirm.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const data = await listPublicMembers(slug);
    return jsonOk(data);
  } catch (err) {
    return jsonError(err);
  }
}

/** POST /api/v1/groups/:slug/members { name } → Mitglied anlegen, Antwort mit Code und Link (nur Verwaltung). */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const session = await requireSession(req, slug);
    return jsonOk(await addMemberCore(session, await readJson(req)), 201);
  } catch (err) {
    return jsonError(err);
  }
}
