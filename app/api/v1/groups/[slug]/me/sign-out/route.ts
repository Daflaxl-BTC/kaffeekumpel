import { signSession } from "@/lib/auth/session";
import { jsonError, jsonOk, requireSession } from "@/lib/api/http";
import { signOutOtherDevicesCore } from "@/lib/api/devices";

export const runtime = "nodejs";

/** POST /api/v1/groups/:slug/me/sign-out → alle anderen Geräte abmelden; { token } gilt für dieses. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const session = await signOutOtherDevicesCore(await requireSession(req, slug));
    return jsonOk({ token: await signSession(session) });
  } catch (err) {
    return jsonError(err);
  }
}
