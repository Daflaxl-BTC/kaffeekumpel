/**
 * Putzbörse: Abläufe für "Mach ich", Freigeben und "Erledigt".
 *
 * Reine Entscheidungen kommen aus logic.ts; hier werden sie gegen den
 * Speicher ausgeführt. Jede Änderung läuft als Compare-and-swap, damit zwei
 * gleichzeitige Tipps (Doppelklick, zwei Geräte) nie doppelt buchen.
 */

import { ApiError } from "@/lib/api/http";
import { decideClaim, decideComplete, decideRelease } from "./logic";
import type { BountyStore } from "./store";
import type { TaskRow } from "./types";

export interface BountyContext {
  group: { id: string; coffee_price_cents: number; bounty_enabled?: boolean | null };
  member: { id: string; role: "admin" | "member" };
}

function conflict(): ApiError {
  return new ApiError(409, "conflict", "Jemand war gerade schneller. Bitte noch einmal ansehen.");
}

function assertEnabled(ctx: BountyContext): void {
  if (ctx.group.bounty_enabled !== true) {
    throw new ApiError(409, "bounty_disabled", "Die Putzbörse ist für diese Kasse nicht eingeschaltet.");
  }
}

async function requireTask(store: BountyStore, ctx: BountyContext, taskId: string): Promise<TaskRow> {
  const task = await store.getTask(ctx.group.id, taskId);
  if (!task) throw new ApiError(404, "task_not_found", "Aufgabe nicht gefunden");
  return task;
}

export async function claimTask(store: BountyStore, ctx: BountyContext, taskId: string, now: Date): Promise<TaskRow> {
  assertEnabled(ctx);
  const task = await requireTask(store, ctx, taskId);
  const d = decideClaim(task, ctx.member.id, now);
  if (!d.ok) {
    if (d.reason === "not_due") throw new ApiError(409, "not_due", "Die Aufgabe ist noch nicht fällig.");
    throw new ApiError(409, "already_claimed", "Die Aufgabe ist schon reserviert.");
  }
  if (d.already) return task;
  const updated = await store.casUpdateTask(task, {
    claimed_by_member_id: ctx.member.id,
    claimed_at: now.toISOString(),
    claimed_until: d.claimed_until.toISOString(),
    claimed_reward_cups: d.reward_cups,
  });
  if (!updated) throw conflict();
  return updated;
}

export async function releaseTask(store: BountyStore, ctx: BountyContext, taskId: string, now: Date): Promise<TaskRow> {
  assertEnabled(ctx);
  const task = await requireTask(store, ctx, taskId);
  const d = decideRelease(task, ctx.member.id, ctx.member.role === "admin", now);
  if (!d.ok) {
    if (d.reason === "not_claimed") throw new ApiError(409, "not_claimed", "Die Aufgabe ist nicht reserviert.");
    throw new ApiError(403, "not_yours", "Nur wer reserviert hat, kann die Aufgabe wieder freigeben.");
  }
  const updated = await store.casUpdateTask(task, {
    claimed_by_member_id: null,
    claimed_at: null,
    claimed_until: null,
    claimed_reward_cups: null,
  });
  if (!updated) throw conflict();
  return updated;
}

export interface CompleteResult {
  task: TaskRow;
  reward_cups: number;
  reward_cents: number;
  donated_cups: number;
  event_id: string;
}

export async function completeTask(
  store: BountyStore,
  ctx: BountyContext,
  taskId: string,
  opts: { donate: boolean },
  now: Date,
): Promise<CompleteResult> {
  assertEnabled(ctx);
  const task = await requireTask(store, ctx, taskId);
  const d = decideComplete(task, ctx.member.id, { donate: opts.donate, coffeePriceCents: ctx.group.coffee_price_cents }, now);
  if (!d.ok) {
    if (d.reason === "too_soon") {
      throw new ApiError(429, "too_soon", "Diese Aufgabe wurde gerade erst erledigt.");
    }
    throw new ApiError(409, "claimed_by_other", "Jemand anderes hat die Aufgabe reserviert.");
  }

  // 1) Aufgabe als erledigt markieren (CAS = Sperre gegen Doppelbuchung) …
  const updated = await store.casUpdateTask(task, {
    last_done_at: now.toISOString(),
    last_done_by_member_id: ctx.member.id,
    claimed_by_member_id: null,
    claimed_at: null,
    claimed_until: null,
    claimed_reward_cups: null,
  });
  if (!updated) throw conflict();

  // 2) … dann das Event mit dem Dankeschön buchen. Scheitert das, Aufgabe zurückdrehen.
  try {
    const eventId = await store.insertChoreEvent({
      group_id: ctx.group.id,
      member_id: ctx.member.id,
      type: d.event_type,
      task_id: task.id,
      reward_cents: d.reward_cents,
    });
    return {
      task: updated,
      reward_cups: d.reward_cups,
      reward_cents: d.reward_cents,
      donated_cups: d.donated_cups,
      event_id: eventId,
    };
  } catch (err) {
    try {
      await store.casUpdateTask(updated, {
        last_done_at: task.last_done_at,
        last_done_by_member_id: task.last_done_by_member_id,
        claimed_by_member_id: task.claimed_by_member_id,
        claimed_at: task.claimed_at,
        claimed_until: task.claimed_until,
        claimed_reward_cups: task.claimed_reward_cups,
      });
    } catch {
      // Zurückdrehen ist Best-Effort: schlimmstenfalls gilt die Aufgabe als
      // erledigt, ohne dass ein Dankeschön gebucht wurde (nie umgekehrt).
    }
    throw err;
  }
}
