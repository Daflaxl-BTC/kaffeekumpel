/**
 * Putzbörse: Kern-Operationen für Web-Actions und /api/v1-Routen.
 * Lädt Kontext, führt die Aktion über lib/bounty/service aus und liefert die
 * Aufgabe in API-Form (SPEC 3) zurück.
 */

import { z } from "zod";
import { supabaseService } from "@/lib/supabase/server";
import { isLiveEvent } from "@/lib/api/events-load";
import type { SessionPayload } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { loadMemberContext, type MemberContext } from "@/lib/api/context";
import { claimTask, completeTask, releaseTask, type BountyContext } from "@/lib/bounty/service";
import { listTasks, supabaseBountyStore } from "@/lib/bounty/store";
import { presentTasks } from "@/lib/bounty/present";
import { DAY_MS, KONTO_WINDOW_DAYS, isChoreEvent } from "@/lib/bounty/logic";
import type { ApiTask } from "@/lib/bounty/types";
import { officeTasks } from "@/lib/office-mode";
import type { MemberRow } from "@/lib/api/types";

export const TaskIdSchema = z.string().uuid();
export const CompleteBodySchema = z.object({ donate: z.boolean().optional().default(false) });

function bountyContext(ctx: MemberContext): BountyContext {
  if (!ctx.me.active) throw new ApiError(403, "forbidden", "Dein Zugang zu dieser Kasse ist deaktiviert.");
  return {
    group: {
      id: ctx.group.id,
      coffee_price_cents: ctx.group.coffee_price_cents,
      bounty_enabled: ctx.group.bounty_enabled,
    },
    member: { id: ctx.me.id, role: ctx.me.role },
  };
}

/** Aktueller Stand einer Aufgabe in API-Form, inklusive Zuteilung. */
async function presentOne(ctx: MemberContext, taskId: string, now: Date): Promise<ApiTask> {
  const sb = supabaseService();
  const since = new Date(now.getTime() - KONTO_WINDOW_DAYS * DAY_MS).toISOString();
  const [rows, membersRes, eventsRes] = await Promise.all([
    listTasks(ctx.group.id),
    sb.from("members").select("*").eq("group_id", ctx.group.id).eq("active", true).order("created_at", { ascending: true }),
    sb
      .from("events")
      .select("*")
      .eq("group_id", ctx.group.id)
      .in("type", ["cleaning", "refill"])
      .gt("created_at", since)
      .order("created_at", { ascending: false })
      .limit(1000),
  ]);
  const members = (membersRes.data ?? []) as MemberRow[];
  const events = (
    (eventsRes.data ?? []) as { member_id: string; type: string; task_id?: string | null; created_at: string; voided_at?: string | null }[]
  )
    .filter(isLiveEvent)
    .filter(isChoreEvent);
  const tasks = presentTasks(rows ?? [], members, events, ctx.group.coffee_price_cents, now);
  const task = tasks.find((t) => t.id === taskId);
  if (!task) throw new ApiError(404, "task_not_found", "Aufgabe nicht gefunden");
  return ctx.group.office_mode === true ? officeTasks([task], ctx.me.id)[0]! : task;
}

export async function claimTaskCore(session: SessionPayload, taskId: string): Promise<{ task: ApiTask }> {
  const id = TaskIdSchema.parse(taskId);
  const ctx = await loadMemberContext(session);
  const now = new Date();
  await claimTask(supabaseBountyStore(), bountyContext(ctx), id, now);
  return { task: await presentOne(ctx, id, now) };
}

export async function releaseTaskCore(session: SessionPayload, taskId: string): Promise<{ task: ApiTask }> {
  const id = TaskIdSchema.parse(taskId);
  const ctx = await loadMemberContext(session);
  const now = new Date();
  await releaseTask(supabaseBountyStore(), bountyContext(ctx), id, now);
  return { task: await presentOne(ctx, id, now) };
}

export interface CompleteTaskResponse {
  task: ApiTask;
  reward_cups: number;
  reward_cents: number;
  event_id: string;
  /** Additiv zu SPEC 3: true, wenn das Dankeschön der Kasse geschenkt wurde. */
  donated: boolean;
  /** Additiv zu SPEC 3: geschenkte Tassen (0, wenn nicht gespendet). */
  donated_cups: number;
}

export async function completeTaskCore(
  session: SessionPayload,
  taskId: string,
  body: unknown,
): Promise<CompleteTaskResponse> {
  const id = TaskIdSchema.parse(taskId);
  const { donate } = CompleteBodySchema.parse(body ?? {});
  const ctx = await loadMemberContext(session);
  const now = new Date();
  const result = await completeTask(supabaseBountyStore(), bountyContext(ctx), id, { donate }, now);
  return {
    task: await presentOne(ctx, id, now),
    reward_cups: result.reward_cups,
    reward_cents: result.reward_cents,
    event_id: result.event_id,
    donated: donate,
    donated_cups: result.donated_cups,
  };
}
