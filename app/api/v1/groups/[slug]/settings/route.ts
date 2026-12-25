import { requireSession, jsonOk, jsonError, readJson } from "@/lib/api/http";
import { updateSettingsCore } from "@/lib/api/settings";

export const runtime = "nodejs";

/**
 * PATCH /api/v1/groups/:slug/settings (nur Admin)
 * Body: beliebige Teilmenge von { bounty_enabled, coffee_price_cents, machine_model,
 *   machine_price_cents, machine_lifetime_cups, beans_price_cents_per_kg, grams_per_cup,
 *   extras_cents_per_cup } → aktualisierter `group`-Block
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const session = await requireSession(req, slug);
    const body: unknown = await readJson(req);
    return jsonOk(await updateSettingsCore(session, body));
  } catch (err) {
    return jsonError(err);
  }
}
