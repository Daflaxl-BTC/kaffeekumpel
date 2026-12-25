/**
 * Verwaltung teilen: Eine Verwalterin ernennt weitere oder nimmt die Rolle
 * zurück. So hängt eine Kasse nicht an einer einzigen Person (Urlaub, neues
 * Gerät ohne hinterlegte E-Mail). Mindestens eine Verwaltung bleibt immer.
 */

import { z } from "zod";
import { supabaseService } from "@/lib/supabase/server";
import type { SessionPayload } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { loadMemberContext, requireAdmin } from "@/lib/api/context";
import { logAudit } from "@/lib/api/audit";

export type MemberRole = "admin" | "member";

/** Reine Regel: Darf die Rolle so geändert werden? null = ja, sonst der Hinweis. */
export function roleChangeBlocker(
  target: { id: string; role: MemberRole },
  role: MemberRole,
  activeAdminIds: readonly string[],
): string | null {
  if (role === "member" && target.role === "admin" && activeAdminIds.every((id) => id === target.id)) {
    return "Eine Kasse braucht mindestens eine Verwaltung. Ernenne zuerst eine zweite Person.";
  }
  return null;
}

export async function setMemberRoleCore(
  session: SessionPayload,
  memberId: string,
  rawRole: unknown,
): Promise<{ name: string; role: MemberRole }> {
  const targetId = z.string().uuid().parse(memberId);
  const role = z.enum(["admin", "member"]).parse(rawRole);
  const { group, me } = await loadMemberContext(session);
  requireAdmin(me);

  const sb = supabaseService();
  const [targetRes, adminsRes] = await Promise.all([
    sb.from("members").select("id, name, role").eq("id", targetId).eq("group_id", group.id).eq("active", true).maybeSingle(),
    sb.from("members").select("id").eq("group_id", group.id).eq("active", true).eq("role", "admin"),
  ]);
  if (targetRes.error || adminsRes.error) {
    throw new ApiError(500, "db_error", (targetRes.error ?? adminsRes.error)!.message);
  }
  const target = targetRes.data as { id: string; name: string; role: MemberRole } | null;
  if (!target) throw new ApiError(404, "member_not_found", "Mitglied nicht gefunden");
  if (target.role === role) return { name: target.name, role };

  const blocker = roleChangeBlocker(target, role, ((adminsRes.data ?? []) as { id: string }[]).map((a) => a.id));
  if (blocker) throw new ApiError(409, "last_admin", blocker);

  const { error } = await sb.from("members").update({ role }).eq("id", target.id).eq("group_id", group.id).eq("active", true);
  if (error) throw new ApiError(500, "db_error", error.message);
  await logAudit({
    group_id: group.id,
    actor_id: me.id,
    target_id: target.id,
    action: role === "admin" ? "role_admin" : "role_member",
  });
  return { name: target.name, role };
}
