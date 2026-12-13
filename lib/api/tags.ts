/**
 * NFC-/QR-Schilder (SPEC 2.2): Status abfragen und mit einer Kasse verbinden.
 */

import { z } from "zod";
import { supabaseService } from "@/lib/supabase/server";
import type { SessionPayload } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { loadMemberContext, requireAdmin } from "@/lib/api/context";
import { isSchemaMissing } from "@/lib/db/errors";
import { parseTagCode } from "@/lib/tags";
import { isValidSlug, normalizeSlug } from "@/lib/slug";

export type TagStatus =
  | { status: "unknown"; slug: null; group_name: null }
  | { status: "unclaimed"; slug: null; group_name: null }
  | { status: "claimed"; slug: string; group_name: string };

const UNKNOWN: TagStatus = { status: "unknown", slug: null, group_name: null };

/**
 * Öffentlich (kein Login): Wer den Code vom Schild kennt, erfährt, ob und mit
 * welcher Kasse es verbunden ist. Unbekannt auch dann, wenn die Tabelle fehlt.
 */
export async function getTagStatus(rawCode: string): Promise<TagStatus> {
  const code = parseTagCode(rawCode);
  if (!code) return UNKNOWN;
  const sb = supabaseService();
  const { data: tag, error } = await sb.from("tags").select("code, group_id").eq("code", code).maybeSingle();
  if (error) {
    if (!isSchemaMissing(error)) console.error("[tags] getTagStatus:", error.message);
    return UNKNOWN;
  }
  if (!tag) return UNKNOWN;
  if (!tag.group_id) return { status: "unclaimed", slug: null, group_name: null };
  const { data: group } = await sb.from("groups").select("slug, name").eq("id", tag.group_id).maybeSingle();
  if (!group) return { status: "unclaimed", slug: null, group_name: null };
  return { status: "claimed", slug: group.slug as string, group_name: group.name as string };
}

export const ClaimTagSchema = z.object({
  slug: z
    .string()
    .max(20)
    .transform((v) => normalizeSlug(v))
    .refine((v) => isValidSlug(v), "Ungültiges Kürzel"),
});

/** Verbindet ein freies Schild mit der Kasse der Session. Nur Admins. */
export async function claimTagCore(session: SessionPayload, rawCode: string): Promise<{ ok: true; slug: string }> {
  const code = parseTagCode(rawCode);
  if (!code) throw new ApiError(404, "tag_not_found", "Dieses Schild kennen wir nicht.");

  const { group, me } = await loadMemberContext(session);
  requireAdmin(me);

  const sb = supabaseService();
  const { data: tag, error } = await sb.from("tags").select("code, group_id").eq("code", code).maybeSingle();
  if (error) {
    if (isSchemaMissing(error)) {
      throw new ApiError(503, "feature_unavailable", "Schilder lassen sich gerade nicht verbinden.");
    }
    throw new ApiError(500, "db_error", error.message);
  }
  if (!tag) throw new ApiError(404, "tag_not_found", "Dieses Schild kennen wir nicht.");
  if (tag.group_id === group.id) return { ok: true, slug: group.slug };
  if (tag.group_id) throw new ApiError(409, "tag_already_claimed", "Dieses Schild gehört schon zu einer anderen Kasse.");

  // Nur verbinden, wenn das Schild in der Zwischenzeit frei geblieben ist.
  const { data: updated, error: upErr } = await sb
    .from("tags")
    .update({ group_id: group.id, claimed_at: new Date().toISOString(), claimed_by_member_id: me.id })
    .eq("code", code)
    .is("group_id", null)
    .select("code");
  if (upErr) throw new ApiError(500, "db_error", upErr.message);
  if (!updated || updated.length === 0) {
    throw new ApiError(409, "tag_already_claimed", "Dieses Schild gehört schon zu einer anderen Kasse.");
  }
  return { ok: true, slug: group.slug };
}
