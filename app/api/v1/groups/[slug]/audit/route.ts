import { jsonError, jsonOk, requireSession } from "@/lib/api/http";
import { listAuditCore } from "@/lib/api/audit";

export const runtime = "nodejs";

/** GET /api/v1/groups/:slug/audit → Protokoll der Verwaltung, für alle Mitglieder. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    return jsonOk(await listAuditCore(await requireSession(req, slug)));
  } catch (err) {
    return jsonError(err);
  }
}
