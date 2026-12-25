import { describe, it, expect } from "vitest";
import { SettingsSchema } from "../lib/api/settings";
import { ClaimTagSchema } from "../lib/api/tags";
import { CompleteBodySchema, TaskIdSchema } from "../lib/api/tasks";
import { isEnumValueMissing, isSchemaMissing } from "../lib/db/errors";
import { toGroupBlock } from "../lib/api/context";
import { normalizeEvent } from "../lib/api/events-load";
import { presentTasks } from "../lib/bounty/present";
import type { TaskRow } from "../lib/bounty/types";
import type { GroupRow } from "../lib/api/types";

describe("PATCH settings: Eingabeprüfung", () => {
  it("akzeptiert jede Teilmenge und ignoriert unbekannte Felder", () => {
    expect(SettingsSchema.parse({ bounty_enabled: true })).toEqual({ bounty_enabled: true });
    expect(SettingsSchema.parse({ coffee_price_cents: 45, hack: "x" })).toEqual({ coffee_price_cents: 45 });
    expect(SettingsSchema.parse({})).toEqual({});
    expect(
      SettingsSchema.parse({
        machine_model: "  DeLonghi Magnifica S ",
        machine_price_cents: 39900,
        machine_lifetime_cups: 8000,
        beans_price_cents_per_kg: 1800,
        grams_per_cup: 9,
        extras_cents_per_cup: 2,
      }),
    ).toEqual({
      machine_model: "DeLonghi Magnifica S",
      machine_price_cents: 39900,
      machine_lifetime_cups: 8000,
      beans_price_cents_per_kg: 1800,
      grams_per_cup: 9,
      extras_cents_per_cup: 2,
    });
  });

  it("leeres Maschinenmodell und null löschen den Wert", () => {
    expect(SettingsSchema.parse({ machine_model: "  " })).toEqual({ machine_model: null });
    expect(SettingsSchema.parse({ machine_model: null, grams_per_cup: null })).toEqual({
      machine_model: null,
      grams_per_cup: null,
    });
  });

  it("lehnt Gleitkomma, negative und unsinnig große Werte ab", () => {
    expect(SettingsSchema.safeParse({ coffee_price_cents: 0.45 }).success).toBe(false);
    expect(SettingsSchema.safeParse({ coffee_price_cents: -1 }).success).toBe(false);
    expect(SettingsSchema.safeParse({ coffee_price_cents: 10_001 }).success).toBe(false);
    expect(SettingsSchema.safeParse({ coffee_price_cents: "45" }).success).toBe(false);
    expect(SettingsSchema.safeParse({ grams_per_cup: 0 }).success).toBe(false);
    expect(SettingsSchema.safeParse({ machine_lifetime_cups: 0 }).success).toBe(false);
    expect(SettingsSchema.safeParse({ bounty_enabled: "true" }).success).toBe(false);
    expect(SettingsSchema.safeParse({ machine_model: "x".repeat(81) }).success).toBe(false);
    expect(SettingsSchema.safeParse({ coffee_price_cents: null }).success).toBe(false);
  });
});

describe("Weitere Eingaben", () => {
  it("Tag verbinden: Kürzel wird normalisiert und geprüft", () => {
    expect(ClaimTagSchema.parse({ slug: "h3k7qp" })).toEqual({ slug: "H3K7QP" });
    expect(ClaimTagSchema.safeParse({ slug: "H3K7Q" }).success).toBe(false);
    expect(ClaimTagSchema.safeParse({}).success).toBe(false);
  });

  it("Erledigen: donate ist optional und muss boolesch sein", () => {
    expect(CompleteBodySchema.parse({})).toEqual({ donate: false });
    expect(CompleteBodySchema.parse({ donate: true })).toEqual({ donate: true });
    expect(CompleteBodySchema.safeParse({ donate: "ja" }).success).toBe(false);
    expect(TaskIdSchema.safeParse("nicht-uuid").success).toBe(false);
    expect(TaskIdSchema.safeParse("7d0c3a52-3a7e-4d0e-9d9c-0b7c4f5f1a11").success).toBe(true);
  });
});

describe("Betrieb ohne eingespielte Migrationen", () => {
  it("erkennt fehlende Tabellen und Spalten", () => {
    expect(isSchemaMissing({ code: "42P01", message: 'relation "public.tasks" does not exist' })).toBe(true);
    expect(isSchemaMissing({ code: "42703", message: "column events.task_id does not exist" })).toBe(true);
    expect(isSchemaMissing({ code: "PGRST205", message: "Could not find the table 'public.tags' in the schema cache" })).toBe(true);
    expect(isSchemaMissing({ code: "PGRST204", message: "Could not find the 'bounty_enabled' column of 'groups' in the schema cache" })).toBe(true);
    expect(isSchemaMissing({ code: "23505", message: "duplicate key value" })).toBe(false);
    expect(isSchemaMissing(null)).toBe(false);
  });

  it("erkennt den fehlenden Enum-Wert round", () => {
    expect(isEnumValueMissing({ code: "22P02", message: 'invalid input value for enum event_type: "round"' })).toBe(true);
    expect(isEnumValueMissing({ code: "23505", message: "x" })).toBe(false);
  });

  it("group-Block: fehlende Spalten ergeben sichere Standardwerte", () => {
    const old: GroupRow = {
      id: "g",
      slug: "H3K7QP",
      name: "SEW DO HN",
      coffee_price_cents: 30,
      currency: "EUR",
      cleaning_interval_days: 7,
      created_at: "2026-04-16T00:00:00Z",
    };
    expect(toGroupBlock(old)).toEqual({
      slug: "H3K7QP",
      name: "SEW DO HN",
      coffee_price_cents: 30,
      currency: "EUR",
      cleaning_interval_days: 7,
      bounty_enabled: false,
      machine_model: null,
      machine_price_cents: null,
      machine_lifetime_cups: null,
      beans_price_cents_per_kg: null,
      grams_per_cup: null,
      extras_cents_per_cup: null,
      // Ohne die Spalte open_join bleibt der Wiedereinstieg offen wie bisher.
      open_join: true,
      office_mode: false,
      joins_open: true,
      created_at: "2026-04-16T00:00:00.000Z",
    });
  });

  it("Events ohne die neuen Spalten bekommen task_id und reward_cents = null", () => {
    const e = normalizeEvent({
      id: "e",
      group_id: "g",
      member_id: "m",
      type: "coffee",
      product_id: null,
      cost_cents: null,
      note: null,
      created_at: "2026-12-01T00:00:00Z",
    });
    expect(e.task_id).toBeNull();
    expect(e.reward_cents).toBeNull();
  });
});

describe("Aufgaben in API-Form", () => {
  const T0 = Date.parse("2026-12-01T08:00:00.000Z");
  const H = 3_600_000;
  const row = (id: string, overrides: Partial<TaskRow> = {}): TaskRow => ({
    id,
    group_id: "g",
    kind: "daily",
    title: `Aufgabe ${id}`,
    interval_hours: 24,
    base_cups: 1,
    step_cups: 1,
    max_cups: 3,
    raise_every_hours: 8,
    active: true,
    last_done_at: new Date(T0).toISOString(),
    last_done_by_member_id: "tom",
    claimed_by_member_id: null,
    claimed_at: null,
    claimed_until: null,
    claimed_reward_cups: null,
    created_at: new Date(T0 - 1000 * H).toISOString(),
    ...overrides,
  });
  const members = [
    { id: "anna", name: "Anna", created_at: "2026-01-01T00:00:00Z", active: true },
    { id: "tom", name: "Tom", created_at: "2026-02-01T00:00:00Z", active: true },
  ];

  it("liefert alle Felder aus SPEC 3 und sortiert Pflicht, Reserviert, Offen, Ruhend", () => {
    const now = new Date(T0 + 24 * H + 9 * H); // offen seit 9 h → 2 Tassen
    const tasks = presentTasks(
      [
        row("idle", { last_done_at: new Date(T0 + 20 * H).toISOString() }),
        row("open"),
        row("claimed", {
          claimed_by_member_id: "anna",
          claimed_until: new Date(now.getTime() + H).toISOString(),
          claimed_reward_cups: 1,
        }),
        row("assigned", { last_done_at: new Date(T0 - 100 * H).toISOString() }),
        row("aus", { active: false }),
      ],
      members,
      [{ member_id: "tom", type: "cleaning", task_id: "x", created_at: new Date(T0).toISOString() }],
      40,
      now,
    );
    expect(tasks.map((t) => t.id)).toEqual(["assigned", "claimed", "open", "idle"]);

    const open = tasks.find((t) => t.id === "open")!;
    expect(open).toEqual({
      id: "open",
      kind: "daily",
      title: "Aufgabe open",
      state: "open",
      due_at: new Date(T0 + 24 * H).toISOString(),
      reward_cups: 2,
      reward_max_cups: 3,
      reward_cents: 80,
      next_raise_at: new Date(T0 + 24 * H + 16 * H).toISOString(),
      claimed_by: null,
      claimed_until: null,
      assigned_to: null,
      last_done_at: new Date(T0).toISOString(),
      last_done_by: { member_id: "tom", name: "Tom" },
      reward_base_cups: 1,
      assign_at: new Date(T0 + 24 * H + 24 * H).toISOString(),
      interval_hours: 24,
    });

    const claimed = tasks.find((t) => t.id === "claimed")!;
    expect(claimed.state).toBe("claimed");
    expect(claimed.claimed_by).toEqual({ member_id: "anna", name: "Anna" });
    expect(claimed.reward_cups).toBe(1);
    expect(claimed.reward_cents).toBe(40);
    expect(claimed.next_raise_at).toBeNull();

    const assigned = tasks.find((t) => t.id === "assigned")!;
    expect(assigned.state).toBe("assigned");
    expect(assigned.reward_cups).toBe(1);
    // Tom hat schon einmal geputzt, Anna noch nie → Anna ist dran
    expect(assigned.assigned_to).toEqual({ member_id: "anna", name: "Anna" });

    const idle = tasks.find((t) => t.id === "idle")!;
    expect(idle.state).toBe("idle");
    expect(idle.reward_cups).toBe(0);
    expect(idle.reward_cents).toBe(0);
    expect(idle.assign_at).toBeNull();
  });

  it("unbekannte Mitglieder (gelöscht oder inaktiv) werden zu null statt zu Platzhaltern", () => {
    const tasks = presentTasks([row("x", { last_done_by_member_id: "weg" })], members, [], 40, new Date(T0));
    expect(tasks[0]!.last_done_by).toBeNull();
  });
});
