import { jsonError, jsonOk, requireSession } from "@/lib/api/http";
import { signOutMemberCore } from "@/lib/api/devices";

export const runtime = "nodejs";

/** POST /api/v1/groups/:slug/members/:id/sign-out → Mitglied auf allen Geräten abmelden (nur Verwaltung). */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  try {
    const { slug, id } = await params;
    const session = await requireSession(req, slug);
    return jsonOk({ ok: true, ...(await signOutMemberCore(session, id)) });
  } catch (err) {
    return jsonError(err);
  }
}
