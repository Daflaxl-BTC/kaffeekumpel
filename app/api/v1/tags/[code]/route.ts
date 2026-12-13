import { jsonOk, jsonError } from "@/lib/api/http";
import { getTagStatus } from "@/lib/api/tags";

export const runtime = "nodejs";

/**
 * GET /api/v1/tags/:code → { status: "unknown"|"unclaimed"|"claimed", slug, group_name }
 * Kein Login nötig: Der Code steht auf dem Schild an der Maschine.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await params;
    return jsonOk(await getTagStatus(code));
  } catch (err) {
    return jsonError(err);
  }
}
