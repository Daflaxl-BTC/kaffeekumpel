/**
 * Putzbörse: schmale Speicher-Schnittstelle. Die Ablauflogik (service.ts) ist
 * gegen diese Schnittstelle geschrieben und mit einem In-Memory-Speicher
 * getestet; hier liegt nur der dünne Supabase-Adapter.
 */

import { supabaseService } from "@/lib/supabase/server";
import { isSchemaMissing } from "@/lib/db/errors";
import { ApiError } from "@/lib/api/http";
import type { TaskRow, TaskTemplate } from "./types";

export type TaskPatch = Partial<
  Pick<
    TaskRow,
    | "last_done_at"
    | "last_done_by_member_id"
    | "claimed_by_member_id"
    | "claimed_at"
    | "claimed_until"
    | "claimed_reward_cups"
  >
>;

export interface ChoreEventInput {
  group_id: string;
  member_id: string;
  type: "cleaning" | "refill";
  task_id: string;
  reward_cents: number;
}

export interface BountyStore {
  getTask(groupId: string, taskId: string): Promise<TaskRow | null>;
  /**
   * Compare-and-swap: schreibt `patch` nur, wenn `last_done_at` und
   * `claimed_until` noch denselben Stand haben wie in `prev`. Gibt die neue
   * Zeile zurück oder null, wenn inzwischen jemand anderes geschrieben hat.
   */
  casUpdateTask(prev: TaskRow, patch: TaskPatch): Promise<TaskRow | null>;
  insertChoreEvent(input: ChoreEventInput): Promise<string>;
}

function unavailable(): ApiError {
  return new ApiError(503, "feature_unavailable", "Die Putzbörse ist gerade nicht verfügbar.");
}

export function supabaseBountyStore(): BountyStore {
  const sb = supabaseService();
  return {
    async getTask(groupId, taskId) {
      const { data, error } = await sb
        .from("tasks")
        .select("*")
        .eq("id", taskId)
        .eq("group_id", groupId)
        .eq("active", true)
        .maybeSingle();
      if (error) {
        if (isSchemaMissing(error)) throw unavailable();
        throw new ApiError(500, "db_error", error.message);
      }
      return (data as TaskRow | null) ?? null;
    },

    async casUpdateTask(prev, patch) {
      let q = sb.from("tasks").update(patch).eq("id", prev.id).eq("group_id", prev.group_id);
      q = prev.last_done_at === null ? q.is("last_done_at", null) : q.eq("last_done_at", prev.last_done_at);
      q = prev.claimed_until === null ? q.is("claimed_until", null) : q.eq("claimed_until", prev.claimed_until);
      const { data, error } = await q.select("*");
      if (error) {
        if (isSchemaMissing(error)) throw unavailable();
        throw new ApiError(500, "db_error", error.message);
      }
      const rows = (data ?? []) as TaskRow[];
      return rows[0] ?? null;
    },

    async insertChoreEvent(input) {
      const { data, error } = await sb.from("events").insert(input).select("id").single();
      if (error || !data) {
        if (isSchemaMissing(error)) throw unavailable();
        throw new ApiError(500, "db_error", error?.message ?? "Event konnte nicht angelegt werden");
      }
      return (data as { id: string }).id;
    },
  };
}

/** Alle aktiven Aufgaben einer Kasse. null = Tabelle fehlt noch (Migration offen). */
export async function listTasks(groupId: string): Promise<TaskRow[] | null> {
  const sb = supabaseService();
  const { data, error } = await sb
    .from("tasks")
    .select("*")
    .eq("group_id", groupId)
    .eq("active", true)
    .order("created_at", { ascending: true });
  if (error) {
    if (isSchemaMissing(error)) return null;
    console.error("[bounty] listTasks:", error.message);
    return null;
  }
  return (data ?? []) as TaskRow[];
}

/** Legt Aufgaben an; vorhandene Titel der Kasse bleiben unberührt. */
export async function insertTasksIfMissing(groupId: string, templates: readonly TaskTemplate[]): Promise<number> {
  const sb = supabaseService();
  const { data, error } = await sb
    .from("tasks")
    .upsert(
      templates.map((t) => ({ ...t, group_id: groupId })),
      { onConflict: "group_id,title", ignoreDuplicates: true },
    )
    .select("id");
  if (error) {
    if (isSchemaMissing(error)) throw unavailable();
    throw new ApiError(500, "db_error", error.message);
  }
  return (data ?? []).length;
}
