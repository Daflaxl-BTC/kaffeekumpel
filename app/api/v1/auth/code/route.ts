import { requestAccessCodeCore } from "@/lib/api/access";
import { jsonOk, jsonError } from "@/lib/api/http";

export const runtime = "nodejs";

/**
 * POST /api/v1/auth/code { slug, member_id }
 * Schickt dem Mitglied einen sechsstelligen Code an die hinterlegte E-Mail-Adresse.
 * Ohne hinterlegte Adresse: { sent: false } mit Hinweis auf die Verwaltung.
 */
export async function POST(req: Request) {
  try {
    return jsonOk(await requestAccessCodeCore(await req.json()));
  } catch (err) {
    return jsonError(err);
  }
}
