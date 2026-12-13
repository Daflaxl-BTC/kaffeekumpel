import { requireSession, jsonOk, jsonError } from "@/lib/api/http";
import { callRoundCore } from "@/lib/api/round";

export const runtime = "nodejs";

/** POST /api/v1/groups/:slug/round → { ok: true }; 429 round_cooldown bei Sperrfrist (30 min je Person) */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const session = await requireSession(req, slug);
    return jsonOk(await callRoundCore(session));
  } catch (err) {
    return jsonError(err);
  }
}
