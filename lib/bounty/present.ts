/**
 * Putzbörse: Zeilen aus public.tasks → API-Form (SPEC 3), inklusive Zuteilung
 * in der Pflichtrunde. Reine Funktion.
 */

import { assignTasks, computeTaskState, type KontoEvent, type KontoMember } from "./logic";
import type { ApiTask, TaskMemberRef, TaskRow } from "./types";

const STATE_ORDER: Record<ApiTask["state"], number> = { assigned: 0, claimed: 1, open: 2, idle: 3 };

export function presentTasks(
  rows: TaskRow[],
  members: (KontoMember & { name: string })[],
  choreEvents: KontoEvent[],
  coffeePriceCents: number,
  now: Date,
): ApiTask[] {
  const names = new Map(members.map((m) => [m.id, m.name]));
  const ref = (id: string | null): TaskMemberRef | null => {
    if (!id) return null;
    const name = names.get(id);
    return name === undefined ? null : { member_id: id, name };
  };

  const active = rows.filter((r) => r.active);
  const computed = active.map((row) => ({ row, c: computeTaskState(row, now) }));
  const assignment = assignTasks(
    computed.filter((x) => x.c.state === "assigned").map((x) => ({ id: x.row.id, assign_at: x.c.assign_at })),
    members,
    choreEvents,
    now,
  );
  const price = Math.max(0, Math.trunc(coffeePriceCents));

  return computed
    .map(({ row, c }): ApiTask => ({
      id: row.id,
      kind: row.kind,
      title: row.title,
      state: c.state,
      due_at: c.due_at.toISOString(),
      reward_cups: c.reward_cups,
      reward_max_cups: Math.max(row.base_cups, row.step_cups > 0 ? row.max_cups : row.base_cups),
      reward_cents: c.reward_cups * price,
      next_raise_at: c.next_raise_at ? c.next_raise_at.toISOString() : null,
      claimed_by: c.state === "claimed" ? ref(c.claimed_by_member_id) : null,
      claimed_until: c.state === "claimed" && c.claimed_until ? c.claimed_until.toISOString() : null,
      assigned_to: c.state === "assigned" ? ref(assignment.get(row.id) ?? null) : null,
      last_done_at: row.last_done_at,
      last_done_by: ref(row.last_done_by_member_id),
      reward_base_cups: row.base_cups,
      assign_at: c.assign_at ? c.assign_at.toISOString() : null,
      interval_hours: row.interval_hours,
    }))
    .sort((a, b) => {
      const s = STATE_ORDER[a.state] - STATE_ORDER[b.state];
      if (s !== 0) return s;
      return Date.parse(a.due_at) - Date.parse(b.due_at);
    });
}
