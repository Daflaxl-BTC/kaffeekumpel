import { releaseGroupTagCore } from "@/lib/api/tags";
import { jsonOk, jsonError, requireSession } from "@/lib/api/http";

export const runtime = "nodejs";

/** DELETE /api/v1/groups/:slug/tags/:code → { released: true } (nur Verwaltung) */
export async function DELETE(req: Request, { params }: { params: Promise<{ slug: string; code: string }> }) {
  try {
    const { slug, code } = await params;
    const session = await requireSession(req, slug);
    return jsonOk(await releaseGroupTagCore(session, code));
  } catch (err) {
    return jsonError(err);
  }
}
