import { requireSession, jsonOk, jsonError } from "@/lib/api/http";
import { claimTaskCore } from "@/lib/api/tasks";

export const runtime = "nodejs";

/** POST /api/v1/groups/:slug/tasks/:id/claim → { task } ("Mach ich", 2 Stunden reserviert) */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  try {
    const { slug, id } = await params;
    const session = await requireSession(req, slug);
    return jsonOk(await claimTaskCore(session, id));
  } catch (err) {
    return jsonError(err);
  }
}
