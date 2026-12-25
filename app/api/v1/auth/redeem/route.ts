import { signSession } from "@/lib/auth/session";
import { redeemAccessCodeCore } from "@/lib/api/access";
import { jsonOk, jsonError, readJson } from "@/lib/api/http";

export const runtime = "nodejs";

/** POST /api/v1/auth/redeem { slug, member_id, code } → { token, member, slug } */
export async function POST(req: Request) {
  try {
    const session = await redeemAccessCodeCore(await readJson(req));
    const token = await signSession(session);
    return jsonOk({
      token,
      member: { id: session.member_id, name: session.name },
      slug: session.slug,
    });
  } catch (err) {
    return jsonError(err);
  }
}
