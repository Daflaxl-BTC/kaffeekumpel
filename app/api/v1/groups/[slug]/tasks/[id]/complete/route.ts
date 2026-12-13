import { requireSession, jsonOk, jsonError } from "@/lib/api/http";
import { completeTaskCore } from "@/lib/api/tasks";

export const runtime = "nodejs";

/**
 * POST /api/v1/groups/:slug/tasks/:id/complete
 * Body (optional): { "donate": false }
 * → { task, reward_cups, reward_cents, event_id, donated, donated_cups }
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  try {
    const { slug, id } = await params;
    const session = await requireSession(req, slug);
    // Leerer Body ist erlaubt (donate = false).
    const text = await req.text();
    const body: unknown = text.trim().length > 0 ? JSON.parse(text) : {};
    return jsonOk(await completeTaskCore(session, id, body));
  } catch (err) {
    return jsonError(err);
  }
}
