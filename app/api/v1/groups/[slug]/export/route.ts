import { ApiError, jsonError, requireSession } from "@/lib/api/http";
import { exportCsvCore, isExportKind } from "@/lib/api/export";

export const runtime = "nodejs";

/** GET /api/v1/groups/:slug/export?art=stand|abrechnungen|einkaeufe → CSV (nur Verwaltung). */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const session = await requireSession(req, slug);
    const kind = new URL(req.url).searchParams.get("art");
    if (!isExportKind(kind)) throw new ApiError(422, "invalid_input", "Diese Tabelle gibt es nicht.");
    const { filename, csv } = await exportCsvCore(session, kind);
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
