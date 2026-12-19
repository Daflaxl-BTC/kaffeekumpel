import { z } from "zod";
import { requireSession, jsonOk, jsonError } from "@/lib/api/http";
import { finalizeSettlementCore } from "@/lib/api/settlement";

export const runtime = "nodejs";

const BodySchema = z.object({ kasse_holder_id: z.string().uuid().nullish() });

/**
 * POST /api/v1/groups/:slug/settlement/finalize → schließt Zeitraum ab (Admin)
 *
 * Optionaler Körper: { "kasse_holder_id": "<Mitglieds-ID>" } übergibt die Kasse
 * an dieses aktive Mitglied. Ohne Körper bleibt sie, wo sie ist.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const session = await requireSession(req, slug);
    const text = await req.text();
    const body = text.trim() ? BodySchema.parse(JSON.parse(text)) : {};
    const result = await finalizeSettlementCore(session, { kasseHolderId: body.kasse_holder_id ?? null });
    return jsonOk(result, 201);
  } catch (err) {
    return jsonError(err);
  }
}
