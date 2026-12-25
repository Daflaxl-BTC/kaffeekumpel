import { jsonError, requireSession } from "@/lib/api/http";
import { exportMyDataCore } from "@/lib/api/export";

export const runtime = "nodejs";

/** GET /api/v1/groups/:slug/me/export → eigene Angaben als JSON-Datei. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const session = await requireSession(req, slug);
    const data = await exportMyDataCore(session);
    return new Response(`${JSON.stringify(data, null, 2)}\n`, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="kaffeekumpel-${session.slug}-meine-daten.json"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
