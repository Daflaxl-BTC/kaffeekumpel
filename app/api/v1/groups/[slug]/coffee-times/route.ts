import { requireSession, jsonOk, jsonError, readJson } from "@/lib/api/http";
import { getCoffeeTimes, saveCoffeeTimes } from "@/lib/api/coffee-times";
import { CoffeeTimesInputSchema } from "@/lib/calendar/times";

export const runtime = "nodejs";

/** GET /api/v1/groups/:slug/coffee-times → feste Kaffeezeiten und die Adressen des Kalenderabos. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    return jsonOk(await getCoffeeTimes(await requireSession(req, slug)));
  } catch (err) {
    return jsonError(err);
  }
}

/** PUT /api/v1/groups/:slug/coffee-times → ersetzt die Liste (jedes aktive Mitglied). */
export async function PUT(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const session = await requireSession(req, slug);
    const body = CoffeeTimesInputSchema.parse(await readJson(req));
    return jsonOk(await saveCoffeeTimes(session, body));
  } catch (err) {
    return jsonError(err);
  }
}
