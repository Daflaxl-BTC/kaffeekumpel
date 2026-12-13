/**
 * Putzbörse: Datenformen.
 *
 * Prämien ("Dankeschön") werden in ganzen Tassen geführt und erst beim
 * Erledigen mit dem Tassenpreis der Kasse in Cents umgerechnet.
 */

export type TaskKind = "daily" | "weekly" | "descale" | "refill" | "custom";
export type TaskState = "idle" | "open" | "claimed" | "assigned";

/** Zeile aus public.tasks. */
export interface TaskRow {
  id: string;
  group_id: string;
  kind: TaskKind;
  title: string;
  interval_hours: number;
  base_cups: number;
  step_cups: number;
  max_cups: number;
  raise_every_hours: number;
  active: boolean;
  last_done_at: string | null;
  last_done_by_member_id: string | null;
  claimed_by_member_id: string | null;
  claimed_at: string | null;
  claimed_until: string | null;
  claimed_reward_cups: number | null;
  created_at: string;
}

/** Felder, die die reine Zustandsberechnung braucht. */
export type TaskTiming = Pick<
  TaskRow,
  | "interval_hours"
  | "base_cups"
  | "step_cups"
  | "max_cups"
  | "raise_every_hours"
  | "last_done_at"
  | "claimed_by_member_id"
  | "claimed_until"
  | "claimed_reward_cups"
  | "created_at"
>;

export interface TaskComputed {
  state: TaskState;
  /** Fälligkeit: letzte Erledigung (oder Anlage) plus Intervall. */
  due_at: Date;
  /** Dankeschön in Tassen, das Erledigen JETZT bringt (idle: 0). */
  reward_cups: number;
  /** Nächste Erhöhung; null, wenn Deckel erreicht, reserviert, zugeteilt oder nicht fällig. */
  next_raise_at: Date | null;
  /** Beginn der Pflichtrunde (Vergangenheit, wenn state = assigned). null bei idle. */
  assign_at: Date | null;
  /** Aktive Reservierung (nur bei state = claimed). */
  claimed_by_member_id: string | null;
  claimed_until: Date | null;
}

export interface TaskTemplate {
  kind: TaskKind;
  title: string;
  interval_hours: number;
  base_cups: number;
  step_cups: number;
  max_cups: number;
  raise_every_hours: number;
}

/** Öffentliche Form einer Aufgabe im API-Vertrag v1 (SPEC 3). */
export interface TaskMemberRef {
  member_id: string;
  name: string;
}

export interface ApiTask {
  id: string;
  kind: TaskKind;
  title: string;
  state: TaskState;
  due_at: string;
  reward_cups: number;
  reward_max_cups: number;
  reward_cents: number;
  next_raise_at: string | null;
  claimed_by: TaskMemberRef | null;
  claimed_until: string | null;
  assigned_to: TaskMemberRef | null;
  last_done_at: string | null;
  last_done_by: TaskMemberRef | null;
  /** Additiv zu SPEC 3: Basisprämie (für "ab 1 Tasse" bei idle). */
  reward_base_cups: number;
  /** Additiv zu SPEC 3: Beginn der Pflichtrunde, ab dann gilt nur noch die Basis. */
  assign_at: string | null;
  /** Additiv zu SPEC 3: Intervall in Stunden. */
  interval_hours: number;
}
