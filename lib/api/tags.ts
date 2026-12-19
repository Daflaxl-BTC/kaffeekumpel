/**
 * NFC-/QR-Schilder (SPEC 2.2): Status abfragen, mit einer Kasse verbinden und
 * eigene Schilder (selbst beschriebene NFC-Sticker) verwalten.
 */

import { z } from "zod";
import { supabaseService } from "@/lib/supabase/server";
import type { SessionPayload } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { loadMemberContext, requireAdmin } from "@/lib/api/context";
import { isSchemaMissing } from "@/lib/db/errors";
import { generateTagCode, parseTagCode, tagUrl } from "@/lib/tags";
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

// ---------------------------------------------------------------------------
// Eigene Schilder (Charge "diy"): Die Verwaltung legt für die eigene Kasse
// einen Code an und schreibt die Adresse selbst auf einen NFC-Sticker.
// ---------------------------------------------------------------------------

export const DIY_BATCH = "diy";
/** Höchstens so viele eigene Schilder pro Kasse gleichzeitig. */
export const DIY_TAGS_MAX_ACTIVE = 30;
/** Höchstens so viele neue eigene Schilder pro Kasse in 24 Stunden. */
export const DIY_TAGS_PER_DAY = 10;

export interface GroupTag {
  code: string;
  /** Feste Adresse für den Sticker, immer mit www. */
  url: string;
  /** true = selbst angelegt; false = gekauftes Schild (Aufsteller). */
  diy: boolean;
  created_at: string;
}

export type DiyTagDecision = "ok" | "too_many_active" | "too_many_today";

/** Reine Regel, damit sie ohne Datenbank testbar ist. */
export function decideDiyTagCreation(activeDiy: number, createdLastDay: number): DiyTagDecision {
  if (activeDiy >= DIY_TAGS_MAX_ACTIVE) return "too_many_active";
  if (createdLastDay >= DIY_TAGS_PER_DAY) return "too_many_today";
  return "ok";
}

interface TagRow {
  code: string;
  batch: string | null;
  created_at: string;
  group_id: string | null;
}

function toGroupTag(row: TagRow): GroupTag {
  return { code: row.code, url: tagUrl(row.code), diy: row.batch === DIY_BATCH, created_at: row.created_at };
}

function tagsUnavailable(): ApiError {
  return new ApiError(503, "feature_unavailable", "Schilder lassen sich gerade nicht verwalten.");
}

/** Alle Schilder der Kasse, neueste zuerst. Nur Admins. */
export async function listGroupTagsCore(session: SessionPayload): Promise<GroupTag[]> {
  const { group, me } = await loadMemberContext(session);
  requireAdmin(me);
  const { data, error } = await supabaseService()
    .from("tags")
    .select("code, batch, created_at, group_id")
    .eq("group_id", group.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    if (isSchemaMissing(error)) throw tagsUnavailable();
    throw new ApiError(500, "db_error", error.message);
  }
  return ((data ?? []) as TagRow[]).map(toGroupTag);
}

/**
 * Legt ein eigenes Schild an, das sofort zur Kasse gehört. Nur Admins.
 * Der Code ist zufällig (32^8); bei einer Kollision wird neu gewürfelt.
 */
export async function createGroupTagCore(
  session: SessionPayload,
  now: Date = new Date(),
): Promise<GroupTag> {
  const { group, me } = await loadMemberContext(session);
  requireAdmin(me);
  const sb = supabaseService();

  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const [activeRes, dayRes] = await Promise.all([
    sb.from("tags").select("code", { count: "exact", head: true }).eq("group_id", group.id).eq("batch", DIY_BATCH),
    sb
      .from("tags")
      .select("code", { count: "exact", head: true })
      .eq("group_id", group.id)
      .eq("batch", DIY_BATCH)
      .gte("created_at", dayAgo),
  ]);
  for (const res of [activeRes, dayRes]) {
    if (res.error) {
      if (isSchemaMissing(res.error)) throw tagsUnavailable();
      throw new ApiError(500, "db_error", res.error.message);
    }
  }
  const decision = decideDiyTagCreation(activeRes.count ?? 0, dayRes.count ?? 0);
  if (decision === "too_many_active") {
    throw new ApiError(
      429,
      "too_many_tags",
      `Eure Kasse hat schon ${DIY_TAGS_MAX_ACTIVE} eigene Schilder. Entferne erst ein altes.`,
    );
  }
  if (decision === "too_many_today") {
    throw new ApiError(429, "too_many_tags_today", "Für heute sind genug neue Schilder angelegt. Morgen geht es weiter.", {
      retry_after_seconds: 3600,
    });
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateTagCode();
    const { data, error } = await sb
      .from("tags")
      .insert({
        code,
        group_id: group.id,
        batch: DIY_BATCH,
        claimed_at: now.toISOString(),
        claimed_by_member_id: me.id,
      })
      .select("code, batch, created_at, group_id")
      .single();
    if (!error && data) return toGroupTag(data as TagRow);
    if (error && error.code === "23505") continue; // Code schon vergeben: neu würfeln
    if (error && isSchemaMissing(error)) throw tagsUnavailable();
    throw new ApiError(500, "db_error", error?.message ?? "insert failed");
  }
  throw new ApiError(500, "db_error", "Kein freier Code gefunden.");
}

/**
 * Löst ein Schild von der Kasse. Nur Admins.
 * Eigene Schilder verschwinden ganz (der Sticker führt danach ins Leere und kann
 * neu beschrieben werden); gekaufte Schilder werden wieder frei.
 */
export async function releaseGroupTagCore(session: SessionPayload, rawCode: string): Promise<{ released: true }> {
  const code = parseTagCode(rawCode);
  if (!code) throw new ApiError(404, "tag_not_found", "Dieses Schild kennen wir nicht.");
  const { group, me } = await loadMemberContext(session);
  requireAdmin(me);
  const sb = supabaseService();

  const { data: tag, error } = await sb
    .from("tags")
    .select("code, batch, created_at, group_id")
    .eq("code", code)
    .maybeSingle();
  if (error) {
    if (isSchemaMissing(error)) throw tagsUnavailable();
    throw new ApiError(500, "db_error", error.message);
  }
  if (!tag || (tag as TagRow).group_id !== group.id) {
    throw new ApiError(404, "tag_not_found", "Dieses Schild gehört nicht zu eurer Kasse.");
  }

  const query =
    (tag as TagRow).batch === DIY_BATCH
      ? sb.from("tags").delete().eq("code", code).eq("group_id", group.id)
      : sb
          .from("tags")
          .update({ group_id: null, claimed_at: null, claimed_by_member_id: null })
          .eq("code", code)
          .eq("group_id", group.id);
  const { error: delErr } = await query;
  if (delErr) throw new ApiError(500, "db_error", delErr.message);
  return { released: true };
}
