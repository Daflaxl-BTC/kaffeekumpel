/**
 * Putzbörse: reine Logik ohne Datenbank und ohne Uhr.
 *
 * Regeln (SPEC 2.1):
 *   idle      vor Fälligkeit (letzte Erledigung + Intervall)
 *   open      fällig; Prämie = Basis + Schritt je vollem Takt, höchstens Deckel
 *   claimed   reserviert für 2 Stunden, Prämie beim Reservieren eingefroren
 *   assigned  Pflichtrunde: Deckel erreicht UND ein weiterer voller Takt vorbei.
 *             Prämie fällt auf die Basis zurück, die Aufgabe wird der aktiven
 *             Person mit dem niedrigsten Putzkonto zugeteilt. Abwarten lohnt nicht.
 *
 * Alle Zeiten in Millisekunden (Integer), alle Prämien in ganzen Tassen.
 */

import type { TaskComputed, TaskKind, TaskTemplate, TaskTiming } from "./types";

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

/** Reservierung "Mach ich" gilt zwei Stunden. */
export const CLAIM_DURATION_MS = 2 * HOUR_MS;
/** Dieselbe Aufgabe kann höchstens einmal je 10 Minuten erledigt werden. */
export const COMPLETE_COOLDOWN_MS = 10 * 60_000;
/** Putzkonto zählt erledigte Aufgaben der letzten 90 Tage. */
export const KONTO_WINDOW_DAYS = 90;
/** Kaffeehelden zählen die letzten 30 Tage. */
export const HEROES_WINDOW_DAYS = 30;

/** Standardaufgaben einer neuen Kasse (SPEC 2.1). */
export const DEFAULT_TASKS: readonly TaskTemplate[] = [
  {
    kind: "daily",
    title: "Tresterbehälter und Schale leeren",
    interval_hours: 24,
    base_cups: 1,
    step_cups: 1,
    max_cups: 3,
    raise_every_hours: 8,
  },
  {
    kind: "weekly",
    title: "Brühgruppe und Milchsystem reinigen",
    interval_hours: 168,
    base_cups: 2,
    step_cups: 2,
    max_cups: 6,
    raise_every_hours: 24,
  },
  {
    kind: "descale",
    title: "Entkalken",
    interval_hours: 720,
    base_cups: 4,
    step_cups: 2,
    max_cups: 8,
    raise_every_hours: 48,
  },
] as const;

function ms(iso: string | null): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : null;
}

/** Ganzzahlige Division, abgerundet (für nichtnegative Integer exakt). */
function divFloor(a: number, b: number): number {
  return (a - (a % b)) / b;
}

/** Anzahl der Erhöhungen, bis der Deckel erreicht ist. */
export function raisesUntilCap(task: Pick<TaskTiming, "base_cups" | "step_cups" | "max_cups">): number {
  const span = Math.max(0, task.max_cups - task.base_cups);
  if (span === 0 || task.step_cups <= 0) return 0;
  return divFloor(span + task.step_cups - 1, task.step_cups);
}

/** Fälligkeit in ms: letzte Erledigung (sonst Anlage) plus Intervall. */
export function dueAtMs(task: Pick<TaskTiming, "last_done_at" | "created_at" | "interval_hours">): number {
  const anchor = ms(task.last_done_at) ?? ms(task.created_at) ?? 0;
  return anchor + task.interval_hours * HOUR_MS;
}

/**
 * Prämie nach der normalen Formel, ohne Reservierung.
 * Gibt außerdem zurück, ob die Pflichtrunde läuft.
 */
function formulaAt(task: TaskTiming, nowMs: number): {
  due: number;
  isDue: boolean;
  mandatory: boolean;
  reward: number;
  nextRaise: number | null;
  assignAt: number | null;
} {
  const due = dueAtMs(task);
  if (nowMs < due) {
    return { due, isDue: false, mandatory: false, reward: 0, nextRaise: null, assignAt: null };
  }
  const raiseMs = Math.max(1, task.raise_every_hours) * HOUR_MS;
  const fullRaises = divFloor(nowMs - due, raiseMs);
  const cap = raisesUntilCap(task);
  // Ohne Schritt (oder Basis = Deckel) kann die Prämie nicht steigen: Deckel = Basis.
  const maxReachable = task.step_cups > 0 ? Math.max(task.base_cups, task.max_cups) : task.base_cups;
  const assignAt = due + (cap + 1) * raiseMs;

  if (fullRaises > cap) {
    return { due, isDue: true, mandatory: true, reward: task.base_cups, nextRaise: null, assignAt };
  }
  const reward = Math.min(task.base_cups + fullRaises * task.step_cups, maxReachable);
  const nextRaise = fullRaises < cap ? due + (fullRaises + 1) * raiseMs : null;
  return { due, isDue: true, mandatory: false, reward, nextRaise, assignAt };
}

/**
 * Zustand einer Aufgabe zum Zeitpunkt `now`.
 * Wer bei `assigned` dran ist, bestimmt `assignTasks` (braucht Mitglieder und Verlauf).
 */
export function computeTaskState(task: TaskTiming, now: Date): TaskComputed {
  const nowMs = now.getTime();
  const f = formulaAt(task, nowMs);

  if (!f.isDue) {
    return {
      state: "idle",
      due_at: new Date(f.due),
      reward_cups: 0,
      next_raise_at: null,
      assign_at: null,
      claimed_by_member_id: null,
      claimed_until: null,
    };
  }

  const claimedUntil = ms(task.claimed_until);
  if (task.claimed_by_member_id && claimedUntil !== null && claimedUntil > nowMs) {
    // Eingefroren. Fehlt der gespeicherte Wert (Altbestand), gilt die Formel von jetzt.
    const frozen = task.claimed_reward_cups ?? f.reward;
    return {
      state: "claimed",
      due_at: new Date(f.due),
      reward_cups: Math.max(0, frozen),
      next_raise_at: null,
      assign_at: f.assignAt === null ? null : new Date(f.assignAt),
      claimed_by_member_id: task.claimed_by_member_id,
      claimed_until: new Date(claimedUntil),
    };
  }

  return {
    state: f.mandatory ? "assigned" : "open",
    due_at: new Date(f.due),
    reward_cups: f.reward,
    next_raise_at: f.nextRaise === null ? null : new Date(f.nextRaise),
    assign_at: f.assignAt === null ? null : new Date(f.assignAt),
    claimed_by_member_id: null,
    claimed_until: null,
  };
}

// ---------------------------------------------------------------------------
// Putzkonto und Zuteilung
// ---------------------------------------------------------------------------

export interface KontoMember {
  id: string;
  created_at: string;
  active: boolean;
}

export interface KontoEvent {
  member_id: string;
  type: string;
  task_id?: string | null;
  created_at: string;
}

export interface KontoEntry {
  member_id: string;
  /** Erledigte Aufgaben im Fenster. */
  count: number;
  /** Letzte Erledigung überhaupt (ms), null = nie. */
  last_at: number | null;
}

/** Zählt als erledigte Aufgabe: jede Reinigung sowie Nachfüllen über die Putzbörse. */
export function isChoreEvent(e: Pick<KontoEvent, "type" | "task_id">): boolean {
  if (e.type === "cleaning") return true;
  return e.type === "refill" && Boolean(e.task_id);
}

/**
 * Putzkonto je aktivem Mitglied: Anzahl erledigter Aufgaben der letzten
 * `windowDays` Tage plus Zeitpunkt der letzten Erledigung.
 */
export function computePutzkonto(
  members: KontoMember[],
  events: KontoEvent[],
  now: Date,
  windowDays: number = KONTO_WINDOW_DAYS,
): KontoEntry[] {
  const nowMs = now.getTime();
  const from = nowMs - windowDays * DAY_MS;
  const entries = new Map<string, KontoEntry>();
  for (const m of members) {
    if (m.active) entries.set(m.id, { member_id: m.id, count: 0, last_at: null });
  }
  for (const e of events) {
    if (!isChoreEvent(e)) continue;
    const entry = entries.get(e.member_id);
    if (!entry) continue;
    const t = Date.parse(e.created_at);
    if (!Number.isFinite(t) || t > nowMs) continue;
    if (entry.last_at === null || t > entry.last_at) entry.last_at = t;
    if (t > from) entry.count += 1;
  }
  return [...entries.values()];
}

function rankForAssignment(entries: KontoEntry[], joinedAt: Map<string, number>): KontoEntry[] {
  return [...entries].sort((a, b) => {
    if (a.count !== b.count) return a.count - b.count;
    const aLast = a.last_at ?? -Infinity;
    const bLast = b.last_at ?? -Infinity;
    if (aLast !== bLast) return aLast - bLast;
    const aJoin = joinedAt.get(a.member_id) ?? 0;
    const bJoin = joinedAt.get(b.member_id) ?? 0;
    if (aJoin !== bJoin) return aJoin - bJoin;
    return a.member_id < b.member_id ? -1 : a.member_id > b.member_id ? 1 : 0;
  });
}

/**
 * Wer ist in der Pflichtrunde dran? Niedrigstes Putzkonto; bei Gleichstand,
 * wer am längsten nicht geputzt hat (nie geputzt zuerst), dann frühester Beitritt.
 */
export function pickAssignee(members: KontoMember[], events: KontoEvent[], now: Date): string | null {
  const entries = computePutzkonto(members, events, now);
  if (entries.length === 0) return null;
  const joinedAt = new Map(members.map((m) => [m.id, Date.parse(m.created_at)]));
  return rankForAssignment(entries, joinedAt)[0]?.member_id ?? null;
}

/**
 * Teilt mehrere Pflichtaufgaben zu. Die am längsten überfällige zuerst; wer
 * eine bekommt, rückt für die nächste rechnerisch nach hinten, damit nicht
 * alles bei einer Person landet.
 */
export function assignTasks(
  mandatory: { id: string; assign_at: Date | null }[],
  members: KontoMember[],
  events: KontoEvent[],
  now: Date,
): Map<string, string> {
  const result = new Map<string, string>();
  const entries = computePutzkonto(members, events, now);
  if (entries.length === 0) return result;
  const joinedAt = new Map(members.map((m) => [m.id, Date.parse(m.created_at)]));
  const working = entries.map((e) => ({ ...e }));
  const ordered = [...mandatory].sort((a, b) => {
    const aT = a.assign_at?.getTime() ?? 0;
    const bT = b.assign_at?.getTime() ?? 0;
    if (aT !== bT) return aT - bT;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  for (const task of ordered) {
    const pick = rankForAssignment(working, joinedAt)[0];
    if (!pick) break;
    result.set(task.id, pick.member_id);
    pick.count += 1;
    pick.last_at = now.getTime();
  }
  return result;
}

/** Kaffeehelden: erledigte Aufgaben je Mitglied in den letzten 30 Tagen, absteigend. */
export function computeHeroes(
  members: KontoMember[],
  events: KontoEvent[],
  now: Date,
): { member_id: string; tasks_done_30d: number }[] {
  return computePutzkonto(members, events, now, HEROES_WINDOW_DAYS)
    .filter((e) => e.count > 0)
    .sort((a, b) => {
      if (a.count !== b.count) return b.count - a.count;
      return (b.last_at ?? 0) - (a.last_at ?? 0);
    })
    .map((e) => ({ member_id: e.member_id, tasks_done_30d: e.count }));
}

// ---------------------------------------------------------------------------
// Entscheidungen: reservieren, freigeben, erledigen
// ---------------------------------------------------------------------------

export type ClaimDecision =
  | { ok: true; already: boolean; claimed_until: Date; reward_cups: number }
  | { ok: false; reason: "not_due" | "already_claimed" };

/** "Mach ich": nur fällige Aufgaben, keine fremde Reservierung überschreiben. */
export function decideClaim(task: TaskTiming, memberId: string, now: Date): ClaimDecision {
  const c = computeTaskState(task, now);
  if (c.state === "idle") return { ok: false, reason: "not_due" };
  if (c.state === "claimed") {
    if (c.claimed_by_member_id === memberId && c.claimed_until) {
      // Eigene Reservierung: nichts verlängern, nichts neu einfrieren.
      return { ok: true, already: true, claimed_until: c.claimed_until, reward_cups: c.reward_cups };
    }
    return { ok: false, reason: "already_claimed" };
  }
  return {
    ok: true,
    already: false,
    claimed_until: new Date(now.getTime() + CLAIM_DURATION_MS),
    reward_cups: c.reward_cups,
  };
}

export type ReleaseDecision = { ok: true } | { ok: false; reason: "not_claimed" | "not_yours" };

/** Reservierung zurückgeben: wer reserviert hat, oder ein Admin. */
export function decideRelease(task: TaskTiming, memberId: string, isAdmin: boolean, now: Date): ReleaseDecision {
  const c = computeTaskState(task, now);
  if (c.state !== "claimed") return { ok: false, reason: "not_claimed" };
  if (c.claimed_by_member_id !== memberId && !isAdmin) return { ok: false, reason: "not_yours" };
  return { ok: true };
}

export type CompleteDecision =
  | {
      ok: true;
      /** Gutgeschriebenes Dankeschön in Tassen (0 bei Spende oder vor Fälligkeit). */
      reward_cups: number;
      /** Gutschrift in Cents = Tassen × Tassenpreis. */
      reward_cents: number;
      /** Gespendete Tassen (nur bei donate = true). */
      donated_cups: number;
      event_type: "cleaning" | "refill";
    }
  | { ok: false; reason: "too_soon" | "claimed_by_other" };

export function eventTypeForKind(kind: TaskKind): "cleaning" | "refill" {
  return kind === "refill" ? "refill" : "cleaning";
}

/**
 * "Erledigt": prüft Doppelklick-Sperre und fremde Reservierung und rechnet
 * das Dankeschön aus. Vor Fälligkeit darf erledigt werden (Uhr läuft neu an),
 * dann aber ohne Dankeschön.
 */
export function decideComplete(
  task: TaskTiming & { kind: TaskKind },
  memberId: string,
  opts: { donate: boolean; coffeePriceCents: number },
  now: Date,
): CompleteDecision {
  const nowMs = now.getTime();
  const lastDone = ms(task.last_done_at);
  if (lastDone !== null && nowMs - lastDone < COMPLETE_COOLDOWN_MS) {
    return { ok: false, reason: "too_soon" };
  }
  const c = computeTaskState(task, now);
  if (c.state === "claimed" && c.claimed_by_member_id !== memberId) {
    return { ok: false, reason: "claimed_by_other" };
  }
  const cups = c.reward_cups;
  const price = Math.max(0, Math.trunc(opts.coffeePriceCents));
  return {
    ok: true,
    reward_cups: opts.donate ? 0 : cups,
    reward_cents: opts.donate ? 0 : cups * price,
    donated_cups: opts.donate ? cups : 0,
    event_type: eventTypeForKind(task.kind),
  };
}
