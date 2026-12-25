import { requireSession, jsonOk, jsonError, readJson } from "@/lib/api/http";
import { claimTagCore, ClaimTagSchema } from "@/lib/api/tags";

export const runtime = "nodejs";

/**
 * POST /api/v1/tags/:code/claim  Body { "slug": "H3K7QP" } (nur Admin der Kasse)
 * → { ok: true, slug }
 */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await params;
    const body: unknown = await readJson(req);
    const { slug } = ClaimTagSchema.parse(body);
    const session = await requireSession(req, slug);
    return jsonOk(await claimTagCore(session, code));
  } catch (err) {
    return jsonError(err);
  }
}
