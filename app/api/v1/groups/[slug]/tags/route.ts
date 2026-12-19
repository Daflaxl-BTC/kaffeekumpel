import { createGroupTagCore, listGroupTagsCore } from "@/lib/api/tags";
import { jsonOk, jsonError, requireSession } from "@/lib/api/http";

export const runtime = "nodejs";

/** GET /api/v1/groups/:slug/tags → { tags: GroupTag[] } (nur Verwaltung) */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const session = await requireSession(req, slug);
    return jsonOk({ tags: await listGroupTagsCore(session) });
  } catch (err) {
    return jsonError(err);
  }
}

/**
 * POST /api/v1/groups/:slug/tags → 201 { tag: GroupTag } (nur Verwaltung)
 * Legt ein eigenes Schild an, das sofort zur Kasse gehört. Die App schreibt
 * danach tag.url auf einen NFC-Sticker.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const session = await requireSession(req, slug);
    return jsonOk({ tag: await createGroupTagCore(session) }, 201);
  } catch (err) {
    return jsonError(err);
  }
}
