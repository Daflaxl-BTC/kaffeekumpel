import { requireSession, jsonOk, jsonError } from "@/lib/api/http";
import { releaseTaskCore } from "@/lib/api/tasks";

export const runtime = "nodejs";

/** POST /api/v1/groups/:slug/tasks/:id/release → { task } (Reservierung zurückgeben) */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  try {
    const { slug, id } = await params;
    const session = await requireSession(req, slug);
    return jsonOk(await releaseTaskCore(session, id));
  } catch (err) {
    return jsonError(err);
  }
}
