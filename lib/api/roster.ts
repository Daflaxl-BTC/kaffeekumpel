/**
 * Verwaltung legt ein Mitglied an: für Kassen mit geschlossenem Beitritt und
 * überall dort, wo jemand nicht selbst scannen soll. Das Ergebnis ist ein
 * persönlicher Link mit Code, einmal verwendbar und 24 Stunden gültig.
 */

import { z } from "zod";
import { supabaseService } from "@/lib/supabase/server";
import type { SessionPayload } from "@/lib/auth/session";
import { loadMemberContext, requireAdmin } from "@/lib/api/context";
import { insertMember } from "@/lib/api/groups";
import { createAdminAccessCodeCore, type AdminCodeResult } from "@/lib/api/access";
import { logAudit } from "@/lib/api/audit";

export const AddMemberSchema = z.object({ name: z.string().trim().min(1).max(50) });

export async function addMemberCore(session: SessionPayload, raw: unknown): Promise<AdminCodeResult> {
  const { name } = AddMemberSchema.parse(raw);
  const { group, me } = await loadMemberContext(session);
  requireAdmin(me);
  const member = await insertMember(supabaseService(), group.id, name);
  await logAudit({ group_id: group.id, actor_id: me.id, target_id: member.id, action: "member_added" });
  return createAdminAccessCodeCore(session, member.id, new Date(), { silent: true });
}
