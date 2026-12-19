/**
 * Profil-Kernlogik — geteilt von Web-Action und /api/v1-Route.
 * Gibt den (evtl. geänderten) Namen zurück, damit der Web-Aufrufer sein
 * Session-Cookie aktualisieren kann.
 */

import { z } from "zod";
import { supabaseService } from "@/lib/supabase/server";
import { normalizePaypalHandle, isValidPaypalHandle } from "@/lib/settlement/paypal";
import type { SessionPayload } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { NOT_A_MEMBER } from "@/lib/api/context";

export const ProfileSchema = z.object({
  name: z.string().min(1).max(50),
  email: z.string().email().optional().or(z.literal("")),
  paypalHandle: z.string().max(40).optional().or(z.literal("")),
});
export type ProfileInput = z.infer<typeof ProfileSchema>;

export interface ProfilePatch {
  name: string;
  email?: string | null;
  paypal_handle?: string | null;
}

/**
 * Nur gesendete Felder ändern: Ein fehlendes Feld bleibt unberührt, ein leerer
 * Text löscht den Wert. So verliert niemand E-Mail oder PayPal-Name, wenn ein
 * Client nur den Namen schickt.
 */
export function buildProfilePatch(parsed: ProfileInput): ProfilePatch {
  const patch: ProfilePatch = { name: parsed.name };
  if (parsed.email !== undefined) patch.email = parsed.email || null;
  if (parsed.paypalHandle !== undefined) {
    const handle = parsed.paypalHandle ? normalizePaypalHandle(parsed.paypalHandle) : "";
    if (handle && !isValidPaypalHandle(handle)) {
      throw new ApiError(422, "invalid_paypal_handle", "Ungültiger PayPal-Handle (nur Buchstaben/Zahlen, max 20).");
    }
    patch.paypal_handle = handle || null;
  }
  return patch;
}

export async function saveProfileCore(
  session: SessionPayload,
  input: ProfileInput,
): Promise<{ name: string; email: string | null; paypal_handle: string | null }> {
  const patch = buildProfilePatch(ProfileSchema.parse(input));

  const sb = supabaseService();
  const { data, error } = await sb
    .from("members")
    .update(patch)
    .eq("id", session.member_id)
    .eq("active", true)
    .select("name, email, paypal_handle")
    .maybeSingle();
  if (error) throw new ApiError(500, "db_error", error.message);
  if (!data) throw new ApiError(401, "unauthenticated", NOT_A_MEMBER);

  const row = data as { name: string; email: string | null; paypal_handle: string | null };
  return { name: row.name, email: row.email, paypal_handle: row.paypal_handle };
}
