import { describe, it, expect } from "vitest";
import { claimTask, completeTask, releaseTask, type BountyContext } from "../lib/bounty/service";
import type { BountyStore, ChoreEventInput, TaskPatch } from "../lib/bounty/store";
import type { TaskRow } from "../lib/bounty/types";
import { CLAIM_DURATION_MS, COMPLETE_COOLDOWN_MS, HOUR_MS } from "../lib/bounty/logic";
import { ApiError } from "../lib/api/http";

const T0 = Date.parse("2026-12-01T08:00:00.000Z");
const at = (ms: number) => new Date(T0 + ms);
const DUE = 24 * HOUR_MS;
const RAISE = 8 * HOUR_MS;

function makeTask(overrides: Partial<TaskRow> = {}): TaskRow {
  return {
    id: "task-1",
    group_id: "g1",
    kind: "daily",
    title: "Tresterbehälter und Schale leeren",
    interval_hours: 24,
    base_cups: 1,
    step_cups: 1,
    max_cups: 3,
    raise_every_hours: 8,
    active: true,
    last_done_at: at(0).toISOString(),
    last_done_by_member_id: null,
    claimed_by_member_id: null,
    claimed_at: null,
    claimed_until: null,
    claimed_reward_cups: null,
    created_at: at(-1000 * HOUR_MS).toISOString(),
    ...overrides,
  };
}

/** In-Memory-Speicher mit echter Compare-and-swap-Semantik. */
class MemoryStore implements BountyStore {
  events: (ChoreEventInput & { id: string })[] = [];
  failEventInsert = false;
  /** Wird vor dem nächsten CAS ausgeführt (simuliert einen gleichzeitigen Schreiber). */
  beforeCas: (() => void) | null = null;
  constructor(public tasks: Map<string, TaskRow>) {}

  async getTask(groupId: string, taskId: string) {
    const t = this.tasks.get(taskId);
    return t && t.group_id === groupId && t.active ? { ...t } : null;
  }
  async casUpdateTask(prev: TaskRow, patch: TaskPatch) {
    const hook = this.beforeCas;
    this.beforeCas = null;
    hook?.();
    const cur = this.tasks.get(prev.id);
    if (!cur) return null;
    if (cur.last_done_at !== prev.last_done_at || cur.claimed_until !== prev.claimed_until) return null;
    const next = { ...cur, ...patch };
    this.tasks.set(prev.id, next);
    return { ...next };
  }
  async insertChoreEvent(input: ChoreEventInput) {
    if (this.failEventInsert) throw new ApiError(500, "db_error", "kaputt");
    const id = `ev-${this.events.length + 1}`;
    this.events.push({ ...input, id });
    return id;
  }
}

const ctx = (memberId: string, role: "admin" | "member" = "member", enabled = true): BountyContext => ({
  group: { id: "g1", coffee_price_cents: 40, bounty_enabled: enabled },
  member: { id: memberId, role },
});

async function expectApiError(p: Promise<unknown>, status: number, code: string) {
  await expect(p).rejects.toMatchObject({ status, code });
}

describe("Putzbörse: Abläufe", () => {
  it("reservieren, dann erledigen: Event mit task_id und eingefrorenem Dankeschön, Aufgabe zurückgesetzt", async () => {
    const store = new MemoryStore(new Map([["task-1", makeTask()]]));
    const claimed = await claimTask(store, ctx("anna"), "task-1", at(DUE + RAISE));
    expect(claimed.claimed_by_member_id).toBe("anna");
    expect(claimed.claimed_reward_cups).toBe(2);
    expect(claimed.claimed_until).toBe(at(DUE + RAISE + CLAIM_DURATION_MS).toISOString());

    const done = await completeTask(store, ctx("anna"), "task-1", { donate: false }, at(DUE + RAISE + HOUR_MS));
    expect(done).toMatchObject({ reward_cups: 2, reward_cents: 80, donated_cups: 0, event_id: "ev-1" });
    expect(store.events).toEqual([
      { id: "ev-1", group_id: "g1", member_id: "anna", type: "cleaning", task_id: "task-1", reward_cents: 80 },
    ]);
    const t = store.tasks.get("task-1")!;
    expect(t.last_done_at).toBe(at(DUE + RAISE + HOUR_MS).toISOString());
    expect(t.last_done_by_member_id).toBe("anna");
    expect(t.claimed_by_member_id).toBeNull();
    expect(t.claimed_until).toBeNull();
    expect(t.claimed_reward_cups).toBeNull();
  });

  it("Doppelklick: zweite Erledigung binnen 10 Minuten wird mit 429 abgelehnt, es entsteht nur ein Event", async () => {
    const store = new MemoryStore(new Map([["task-1", makeTask()]]));
    await completeTask(store, ctx("anna"), "task-1", { donate: false }, at(DUE));
    await expectApiError(
      completeTask(store, ctx("anna"), "task-1", { donate: false }, at(DUE + 2000)),
      429,
      "too_soon",
    );
    await expectApiError(
      completeTask(store, ctx("tom"), "task-1", { donate: false }, at(DUE + COMPLETE_COOLDOWN_MS - 1)),
      429,
      "too_soon",
    );
    expect(store.events).toHaveLength(1);
  });

  it("zwei gleichzeitige Erledigungen: nur eine gewinnt (CAS), keine doppelte Gutschrift", async () => {
    const store = new MemoryStore(new Map([["task-1", makeTask()]]));
    // Beide lesen denselben Stand; tom schreibt, bevor annas CAS ankommt.
    store.beforeCas = () => {
      const cur = store.tasks.get("task-1")!;
      store.tasks.set("task-1", { ...cur, last_done_at: at(DUE).toISOString(), last_done_by_member_id: "tom" });
    };
    await expectApiError(completeTask(store, ctx("anna"), "task-1", { donate: false }, at(DUE)), 409, "conflict");
    expect(store.events).toHaveLength(0);
    expect(store.tasks.get("task-1")!.last_done_by_member_id).toBe("tom");
  });

  it("zwei gleichzeitige Reservierungen: nur eine gewinnt", async () => {
    const store = new MemoryStore(new Map([["task-1", makeTask()]]));
    store.beforeCas = () => {
      const cur = store.tasks.get("task-1")!;
      store.tasks.set("task-1", {
        ...cur,
        claimed_by_member_id: "tom",
        claimed_until: at(DUE + CLAIM_DURATION_MS).toISOString(),
        claimed_reward_cups: 1,
      });
    };
    await expectApiError(claimTask(store, ctx("anna"), "task-1", at(DUE)), 409, "conflict");
    expect(store.tasks.get("task-1")!.claimed_by_member_id).toBe("tom");
  });

  it("fremde Reservierung: weder reservieren noch erledigen noch freigeben", async () => {
    const store = new MemoryStore(new Map([["task-1", makeTask()]]));
    await claimTask(store, ctx("anna"), "task-1", at(DUE));
    await expectApiError(claimTask(store, ctx("tom"), "task-1", at(DUE + 1000)), 409, "already_claimed");
    await expectApiError(
      completeTask(store, ctx("tom"), "task-1", { donate: false }, at(DUE + 1000)),
      409,
      "claimed_by_other",
    );
    await expectApiError(releaseTask(store, ctx("tom"), "task-1", at(DUE + 1000)), 403, "not_yours");
    expect(store.events).toHaveLength(0);
  });

  it("abgelaufene Reservierung: andere Person erledigt zur normalen Prämie", async () => {
    const store = new MemoryStore(new Map([["task-1", makeTask()]]));
    await claimTask(store, ctx("anna"), "task-1", at(DUE));
    const done = await completeTask(store, ctx("tom"), "task-1", { donate: false }, at(DUE + RAISE));
    expect(done.reward_cups).toBe(2);
    expect(store.events[0]).toMatchObject({ member_id: "tom", reward_cents: 80 });
  });

  it("eigene Reservierung erneut: idempotent, Frist wird nicht verlängert", async () => {
    const store = new MemoryStore(new Map([["task-1", makeTask()]]));
    const first = await claimTask(store, ctx("anna"), "task-1", at(DUE));
    const again = await claimTask(store, ctx("anna"), "task-1", at(DUE + HOUR_MS));
    expect(again.claimed_until).toBe(first.claimed_until);
  });

  it("freigeben: durch die Person selbst oder einen Admin; danach wieder offen", async () => {
    const store = new MemoryStore(new Map([["task-1", makeTask()]]));
    await claimTask(store, ctx("anna"), "task-1", at(DUE));
    const released = await releaseTask(store, ctx("chef", "admin"), "task-1", at(DUE + 1000));
    expect(released.claimed_by_member_id).toBeNull();
    await expectApiError(releaseTask(store, ctx("anna"), "task-1", at(DUE + 2000)), 409, "not_claimed");
    await claimTask(store, ctx("tom"), "task-1", at(DUE + 3000));
    expect(store.tasks.get("task-1")!.claimed_by_member_id).toBe("tom");
  });

  it("Der Kasse schenken: Event mit 0 Cent, Aufgabe trotzdem erledigt", async () => {
    const store = new MemoryStore(new Map([["task-1", makeTask()]]));
    const done = await completeTask(store, ctx("anna"), "task-1", { donate: true }, at(DUE + 2 * RAISE));
    expect(done).toMatchObject({ reward_cups: 0, reward_cents: 0, donated_cups: 3 });
    expect(store.events[0]!.reward_cents).toBe(0);
    expect(store.tasks.get("task-1")!.last_done_by_member_id).toBe("anna");
  });

  it("Pflichtrunde: jede Person erledigt zur Basisprämie", async () => {
    const store = new MemoryStore(new Map([["task-1", makeTask()]]));
    const done = await completeTask(store, ctx("eva"), "task-1", { donate: false }, at(DUE + 10 * RAISE));
    expect(done.reward_cups).toBe(1);
    expect(done.reward_cents).toBe(40);
  });

  it("nicht fällig: reservieren geht nicht, erledigen bringt kein Dankeschön", async () => {
    const store = new MemoryStore(new Map([["task-1", makeTask()]]));
    await expectApiError(claimTask(store, ctx("anna"), "task-1", at(HOUR_MS)), 409, "not_due");
    const done = await completeTask(store, ctx("anna"), "task-1", { donate: false }, at(HOUR_MS));
    expect(done.reward_cents).toBe(0);
  });

  it("Event-Buchung scheitert: Aufgabe wird zurückgedreht, Reservierung bleibt erhalten", async () => {
    const store = new MemoryStore(new Map([["task-1", makeTask()]]));
    const claimed = await claimTask(store, ctx("anna"), "task-1", at(DUE));
    store.failEventInsert = true;
    await expectApiError(completeTask(store, ctx("anna"), "task-1", { donate: false }, at(DUE + 1000)), 500, "db_error");
    const t = store.tasks.get("task-1")!;
    expect(t.last_done_at).toBe(at(0).toISOString());
    expect(t.claimed_by_member_id).toBe("anna");
    expect(t.claimed_until).toBe(claimed.claimed_until);
    // danach klappt es regulär
    store.failEventInsert = false;
    const done = await completeTask(store, ctx("anna"), "task-1", { donate: false }, at(DUE + 2000));
    expect(done.reward_cups).toBe(1);
  });

  it("Putzbörse aus, fremde Kasse, unbekannte oder inaktive Aufgabe", async () => {
    const store = new MemoryStore(
      new Map([
        ["task-1", makeTask()],
        ["task-x", makeTask({ id: "task-x", group_id: "andere" })],
        ["task-off", makeTask({ id: "task-off", active: false })],
      ]),
    );
    await expectApiError(claimTask(store, ctx("anna", "member", false), "task-1", at(DUE)), 409, "bounty_disabled");
    await expectApiError(
      completeTask(store, ctx("anna", "member", false), "task-1", { donate: false }, at(DUE)),
      409,
      "bounty_disabled",
    );
    await expectApiError(claimTask(store, ctx("anna"), "task-x", at(DUE)), 404, "task_not_found");
    await expectApiError(claimTask(store, ctx("anna"), "task-off", at(DUE)), 404, "task_not_found");
    await expectApiError(claimTask(store, ctx("anna"), "gibt-es-nicht", at(DUE)), 404, "task_not_found");
  });
});
