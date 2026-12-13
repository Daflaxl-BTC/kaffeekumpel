import { describe, it, expect } from "vitest";
import {
  CLAIM_DURATION_MS,
  COMPLETE_COOLDOWN_MS,
  DAY_MS,
  DEFAULT_TASKS,
  HOUR_MS,
  assignTasks,
  computeHeroes,
  computePutzkonto,
  computeTaskState,
  decideClaim,
  decideComplete,
  decideRelease,
  pickAssignee,
  raisesUntilCap,
} from "../lib/bounty/logic";
import type { TaskKind, TaskTiming } from "../lib/bounty/types";

const T0 = Date.parse("2026-12-01T08:00:00.000Z");
const at = (offsetMs: number) => new Date(T0 + offsetMs);
const iso = (offsetMs: number) => at(offsetMs).toISOString();

/** Tagesaufgabe: 24 h Intervall, 1 / +1 / max 3, Takt 8 h. Zuletzt erledigt bei T0. */
function daily(overrides: Partial<TaskTiming> = {}): TaskTiming & { kind: TaskKind } {
  return {
    kind: "daily",
    interval_hours: 24,
    base_cups: 1,
    step_cups: 1,
    max_cups: 3,
    raise_every_hours: 8,
    last_done_at: iso(0),
    claimed_by_member_id: null,
    claimed_until: null,
    claimed_reward_cups: null,
    created_at: iso(-30 * DAY_MS),
    ...overrides,
  };
}

const DUE = 24 * HOUR_MS;
const RAISE = 8 * HOUR_MS;

describe("Standardaufgaben", () => {
  it("entsprechen der Tabelle aus der Spezifikation", () => {
    expect(DEFAULT_TASKS.map((t) => [t.kind, t.interval_hours, t.base_cups, t.step_cups, t.max_cups, t.raise_every_hours])).toEqual([
      ["daily", 24, 1, 1, 3, 8],
      ["weekly", 168, 2, 2, 6, 24],
      ["descale", 720, 4, 2, 8, 48],
    ]);
  });

  it("raisesUntilCap rundet auf und kommt mit Sonderfällen klar", () => {
    expect(raisesUntilCap({ base_cups: 1, step_cups: 1, max_cups: 3 })).toBe(2);
    expect(raisesUntilCap({ base_cups: 2, step_cups: 2, max_cups: 6 })).toBe(2);
    expect(raisesUntilCap({ base_cups: 1, step_cups: 2, max_cups: 4 })).toBe(2);
    expect(raisesUntilCap({ base_cups: 3, step_cups: 1, max_cups: 3 })).toBe(0);
    expect(raisesUntilCap({ base_cups: 1, step_cups: 0, max_cups: 5 })).toBe(0);
  });
});

describe("computeTaskState", () => {
  it("idle vor Fälligkeit, ohne Prämie und ohne nächste Erhöhung", () => {
    const c = computeTaskState(daily(), at(DUE - 1));
    expect(c.state).toBe("idle");
    expect(c.reward_cups).toBe(0);
    expect(c.next_raise_at).toBeNull();
    expect(c.assign_at).toBeNull();
    expect(c.due_at.getTime()).toBe(T0 + DUE);
  });

  it("genau zur Fälligkeit: open mit Basisprämie", () => {
    const c = computeTaskState(daily(), at(DUE));
    expect(c.state).toBe("open");
    expect(c.reward_cups).toBe(1);
    expect(c.next_raise_at?.getTime()).toBe(T0 + DUE + RAISE);
    expect(c.assign_at?.getTime()).toBe(T0 + DUE + 3 * RAISE);
  });

  it("eine Millisekunde vor dem Takt bleibt die Prämie, genau am Takt steigt sie", () => {
    expect(computeTaskState(daily(), at(DUE + RAISE - 1)).reward_cups).toBe(1);
    const c = computeTaskState(daily(), at(DUE + RAISE));
    expect(c.reward_cups).toBe(2);
    expect(c.next_raise_at?.getTime()).toBe(T0 + DUE + 2 * RAISE);
  });

  it("Deckel: Prämie steigt nicht weiter, next_raise_at entfällt", () => {
    const c = computeTaskState(daily(), at(DUE + 2 * RAISE));
    expect(c.state).toBe("open");
    expect(c.reward_cups).toBe(3);
    expect(c.next_raise_at).toBeNull();
    const kurzVorPflicht = computeTaskState(daily(), at(DUE + 3 * RAISE - 1));
    expect(kurzVorPflicht.state).toBe("open");
    expect(kurzVorPflicht.reward_cups).toBe(3);
  });

  it("Pflichtrunde: Deckel erreicht und ein weiterer voller Takt vorbei, Prämie fällt auf die Basis", () => {
    const c = computeTaskState(daily(), at(DUE + 3 * RAISE));
    expect(c.state).toBe("assigned");
    expect(c.reward_cups).toBe(1);
    expect(c.next_raise_at).toBeNull();
    expect(c.assign_at?.getTime()).toBe(T0 + DUE + 3 * RAISE);
    // bleibt auch Wochen später so
    const spaet = computeTaskState(daily(), at(DUE + 100 * RAISE));
    expect(spaet.state).toBe("assigned");
    expect(spaet.reward_cups).toBe(1);
  });

  it("krummer Schritt: letzte Erhöhung wird auf den Deckel begrenzt", () => {
    const t = daily({ base_cups: 1, step_cups: 2, max_cups: 4 });
    expect(computeTaskState(t, at(DUE)).reward_cups).toBe(1);
    expect(computeTaskState(t, at(DUE + RAISE)).reward_cups).toBe(3);
    expect(computeTaskState(t, at(DUE + 2 * RAISE)).reward_cups).toBe(4);
    expect(computeTaskState(t, at(DUE + 3 * RAISE)).state).toBe("assigned");
  });

  it("Basis gleich Deckel: nach einem Takt Pflichtrunde", () => {
    const t = daily({ base_cups: 2, step_cups: 1, max_cups: 2 });
    const offen = computeTaskState(t, at(DUE));
    expect(offen.state).toBe("open");
    expect(offen.reward_cups).toBe(2);
    expect(offen.next_raise_at).toBeNull();
    expect(computeTaskState(t, at(DUE + RAISE)).state).toBe("assigned");
  });

  it("Schritt 0: Prämie bleibt auf der Basis", () => {
    const t = daily({ base_cups: 1, step_cups: 0, max_cups: 5 });
    expect(computeTaskState(t, at(DUE + RAISE - 1)).reward_cups).toBe(1);
    expect(computeTaskState(t, at(DUE + RAISE)).state).toBe("assigned");
  });

  it("nie erledigt: Anker ist das Anlagedatum", () => {
    const t = daily({ last_done_at: null, created_at: iso(0) });
    expect(computeTaskState(t, at(DUE - 1)).state).toBe("idle");
    expect(computeTaskState(t, at(DUE)).state).toBe("open");
  });

  it("Reservierung friert die Prämie ein", () => {
    const t = daily({
      claimed_by_member_id: "anna",
      claimed_until: iso(DUE + RAISE + CLAIM_DURATION_MS),
      claimed_reward_cups: 2,
    });
    // Ohne Reservierung wäre hier schon die dritte Tasse erreicht? Nein: +1,5 h nach Takt 1.
    const c = computeTaskState(t, at(DUE + RAISE + 90 * 60_000));
    expect(c.state).toBe("claimed");
    expect(c.reward_cups).toBe(2);
    expect(c.claimed_by_member_id).toBe("anna");
    expect(c.next_raise_at).toBeNull();
  });

  it("Reservierung bleibt eingefroren, auch wenn die Formel inzwischen mehr gäbe", () => {
    const t = daily({
      claimed_by_member_id: "anna",
      claimed_until: iso(DUE + 2 * RAISE + 60_000),
      claimed_reward_cups: 2,
    });
    const c = computeTaskState(t, at(DUE + 2 * RAISE));
    expect(c.state).toBe("claimed");
    expect(c.reward_cups).toBe(2);
  });

  it("abgelaufene Reservierung: wieder open mit normaler Formel", () => {
    const t = daily({
      claimed_by_member_id: "anna",
      claimed_until: iso(DUE + RAISE),
      claimed_reward_cups: 1,
    });
    // genau zum Ablauf gilt die Reservierung nicht mehr
    const c = computeTaskState(t, at(DUE + RAISE));
    expect(c.state).toBe("open");
    expect(c.reward_cups).toBe(2);
    expect(c.claimed_by_member_id).toBeNull();
    expect(c.claimed_until).toBeNull();
  });

  it("abgelaufene Reservierung kann direkt in die Pflichtrunde führen", () => {
    const t = daily({
      claimed_by_member_id: "anna",
      claimed_until: iso(DUE + 3 * RAISE - 60_000),
      claimed_reward_cups: 3,
    });
    const c = computeTaskState(t, at(DUE + 3 * RAISE));
    expect(c.state).toBe("assigned");
    expect(c.reward_cups).toBe(1);
  });

  it("alte Reservierungsdaten an einer nicht fälligen Aufgabe werden ignoriert", () => {
    const t = daily({ claimed_by_member_id: "anna", claimed_until: iso(DUE), claimed_reward_cups: 3 });
    expect(computeTaskState(t, at(HOUR_MS)).state).toBe("idle");
  });
});

describe("Reservieren und Freigeben", () => {
  it("vor Fälligkeit nicht möglich", () => {
    expect(decideClaim(daily(), "anna", at(DUE - 1))).toEqual({ ok: false, reason: "not_due" });
  });

  it("reserviert für zwei Stunden und friert die aktuelle Prämie ein", () => {
    const d = decideClaim(daily(), "anna", at(DUE + RAISE));
    expect(d).toEqual({
      ok: true,
      already: false,
      claimed_until: at(DUE + RAISE + CLAIM_DURATION_MS),
      reward_cups: 2,
    });
  });

  it("fremde Reservierung kann nicht übernommen werden, eigene ist idempotent", () => {
    const t = daily({
      claimed_by_member_id: "anna",
      claimed_until: iso(DUE + CLAIM_DURATION_MS),
      claimed_reward_cups: 1,
    });
    expect(decideClaim(t, "tom", at(DUE + HOUR_MS))).toEqual({ ok: false, reason: "already_claimed" });
    const eigene = decideClaim(t, "anna", at(DUE + HOUR_MS));
    expect(eigene.ok && eigene.already).toBe(true);
    expect(eigene.ok && eigene.claimed_until.getTime()).toBe(T0 + DUE + CLAIM_DURATION_MS);
  });

  it("nach Ablauf darf jemand anderes reservieren", () => {
    const t = daily({
      claimed_by_member_id: "anna",
      claimed_until: iso(DUE + CLAIM_DURATION_MS),
      claimed_reward_cups: 1,
    });
    const d = decideClaim(t, "tom", at(DUE + CLAIM_DURATION_MS));
    expect(d.ok).toBe(true);
  });

  it("in der Pflichtrunde reserviert man zur Basisprämie", () => {
    const d = decideClaim(daily(), "tom", at(DUE + 5 * RAISE));
    expect(d.ok && d.reward_cups).toBe(1);
  });

  it("freigeben darf nur, wer reserviert hat, oder ein Admin", () => {
    const t = daily({
      claimed_by_member_id: "anna",
      claimed_until: iso(DUE + CLAIM_DURATION_MS),
      claimed_reward_cups: 1,
    });
    const now = at(DUE + HOUR_MS);
    expect(decideRelease(t, "anna", false, now)).toEqual({ ok: true });
    expect(decideRelease(t, "tom", false, now)).toEqual({ ok: false, reason: "not_yours" });
    expect(decideRelease(t, "tom", true, now)).toEqual({ ok: true });
    expect(decideRelease(daily(), "anna", false, now)).toEqual({ ok: false, reason: "not_claimed" });
    // abgelaufen = nicht mehr reserviert
    expect(decideRelease(t, "anna", false, at(DUE + CLAIM_DURATION_MS))).toEqual({ ok: false, reason: "not_claimed" });
  });
});

describe("Erledigen", () => {
  const opts = { donate: false, coffeePriceCents: 40 };

  it("Dankeschön = Tassen mal Tassenpreis, als cleaning-Event", () => {
    const d = decideComplete(daily(), "anna", opts, at(DUE + 2 * RAISE));
    expect(d).toEqual({ ok: true, reward_cups: 3, reward_cents: 120, donated_cups: 0, event_type: "cleaning" });
  });

  it("refill-Aufgaben erzeugen ein refill-Event", () => {
    const d = decideComplete({ ...daily(), kind: "refill" }, "anna", opts, at(DUE));
    expect(d.ok && d.event_type).toBe("refill");
  });

  it("Der Kasse schenken: 0 Cent, gespendete Tassen werden ausgewiesen", () => {
    const d = decideComplete(daily(), "anna", { donate: true, coffeePriceCents: 40 }, at(DUE + RAISE));
    expect(d).toEqual({ ok: true, reward_cups: 0, reward_cents: 0, donated_cups: 2, event_type: "cleaning" });
  });

  it("Doppel-Erledigung innerhalb von 10 Minuten wird abgelehnt, genau nach 10 Minuten nicht", () => {
    const t = daily({ last_done_at: iso(DUE) });
    expect(decideComplete(t, "anna", opts, at(DUE + COMPLETE_COOLDOWN_MS - 1))).toEqual({ ok: false, reason: "too_soon" });
    expect(decideComplete(t, "tom", opts, at(DUE + 1000))).toEqual({ ok: false, reason: "too_soon" });
    const danach = decideComplete(t, "anna", opts, at(DUE + COMPLETE_COOLDOWN_MS));
    expect(danach).toEqual({ ok: true, reward_cups: 0, reward_cents: 0, donated_cups: 0, event_type: "cleaning" });
  });

  it("vor Fälligkeit erledigt: erlaubt, aber ohne Dankeschön", () => {
    const d = decideComplete(daily(), "anna", opts, at(12 * HOUR_MS));
    expect(d.ok && d.reward_cents).toBe(0);
  });

  it("fremde Reservierung kann nicht übersprungen werden", () => {
    const t = daily({
      claimed_by_member_id: "anna",
      claimed_until: iso(DUE + CLAIM_DURATION_MS),
      claimed_reward_cups: 1,
    });
    expect(decideComplete(t, "tom", opts, at(DUE + HOUR_MS))).toEqual({ ok: false, reason: "claimed_by_other" });
  });

  it("wer reserviert hat, erledigt zur eingefrorenen Prämie", () => {
    const t = daily({
      claimed_by_member_id: "anna",
      claimed_until: iso(DUE + RAISE + 60_000),
      claimed_reward_cups: 1,
    });
    // die Formel gäbe inzwischen 2 Tassen
    const d = decideComplete(t, "anna", opts, at(DUE + RAISE + 1000));
    expect(d.ok && d.reward_cups).toBe(1);
    expect(d.ok && d.reward_cents).toBe(40);
  });

  it("nach Ablauf der Reservierung darf jede Person erledigen, zur normalen Prämie", () => {
    const t = daily({
      claimed_by_member_id: "anna",
      claimed_until: iso(DUE + CLAIM_DURATION_MS),
      claimed_reward_cups: 1,
    });
    const d = decideComplete(t, "tom", opts, at(DUE + RAISE));
    expect(d.ok && d.reward_cups).toBe(2);
  });

  it("Pflichtrunde: jede Person darf erledigen und bekommt die Basis", () => {
    const d = decideComplete(daily(), "irgendwer", opts, at(DUE + 4 * RAISE));
    expect(d.ok && d.reward_cups).toBe(1);
    expect(d.ok && d.reward_cents).toBe(40);
  });

  it("Tassenpreis 0: Dankeschön in Tassen bleibt, Cents sind 0", () => {
    const d = decideComplete(daily(), "anna", { donate: false, coffeePriceCents: 0 }, at(DUE));
    expect(d).toEqual({ ok: true, reward_cups: 1, reward_cents: 0, donated_cups: 0, event_type: "cleaning" });
  });
});

describe("Putzkonto und Zuteilung", () => {
  const members = [
    { id: "anna", created_at: iso(-300 * DAY_MS), active: true },
    { id: "tom", created_at: iso(-200 * DAY_MS), active: true },
    { id: "eva", created_at: iso(-100 * DAY_MS), active: true },
    { id: "weg", created_at: iso(-400 * DAY_MS), active: false },
  ];
  const now = at(0);
  const clean = (member_id: string, daysAgo: number, task_id: string | null = "t1") => ({
    member_id,
    type: "cleaning",
    task_id,
    created_at: iso(-daysAgo * DAY_MS),
  });

  it("zählt Reinigungen und Putzbörsen-Nachfüllen der letzten 90 Tage, sonst nichts", () => {
    const events = [
      clean("anna", 1),
      clean("anna", 89),
      clean("anna", 91), // außerhalb des Fensters
      clean("tom", 5, null), // alter "Geputzt"-Knopf zählt mit
      { member_id: "tom", type: "refill", task_id: "t9", created_at: iso(-2 * DAY_MS) },
      { member_id: "tom", type: "refill", task_id: null, created_at: iso(-2 * DAY_MS) }, // freies Nachfüllen zählt nicht
      { member_id: "eva", type: "coffee", task_id: null, created_at: iso(-1 * DAY_MS) },
      clean("weg", 1),
    ];
    const konto = new Map(computePutzkonto(members, events, now).map((k) => [k.member_id, k.count]));
    expect(konto.get("anna")).toBe(2);
    expect(konto.get("tom")).toBe(2);
    expect(konto.get("eva")).toBe(0);
    expect(konto.has("weg")).toBe(false);
  });

  it("niedrigstes Putzkonto ist dran", () => {
    const events = [clean("anna", 1), clean("tom", 2), clean("tom", 3)];
    expect(pickAssignee(members, events, now)).toBe("eva");
  });

  it("Gleichstand: wer am längsten nicht geputzt hat", () => {
    const events = [clean("anna", 10), clean("tom", 20), clean("eva", 5)];
    expect(pickAssignee(members, events, now)).toBe("tom");
  });

  it("Gleichstand bei 0: wer früher schon einmal geputzt hat, kommt nach denen, die nie geputzt haben", () => {
    // anna hat vor 120 Tagen geputzt (zählt nicht mehr), tom und eva nie
    const events = [clean("anna", 120)];
    expect(pickAssignee(members, events, now)).toBe("tom"); // früherer Beitritt als eva
  });

  it("völliger Gleichstand: frühestes Beitrittsdatum", () => {
    expect(pickAssignee(members, [], now)).toBe("anna");
  });

  it("inaktive Mitglieder werden nie zugeteilt, ohne Aktive gibt es niemanden", () => {
    expect(pickAssignee([members[3]!], [], now)).toBeNull();
    expect(pickAssignee(members, [clean("anna", 1), clean("tom", 1), clean("eva", 1)], now)).not.toBe("weg");
  });

  it("mehrere Pflichtaufgaben verteilen sich, die älteste zuerst", () => {
    const tasks = [
      { id: "jung", assign_at: at(-HOUR_MS) },
      { id: "alt", assign_at: at(-5 * HOUR_MS) },
      { id: "mittel", assign_at: at(-3 * HOUR_MS) },
    ];
    const result = assignTasks(tasks, members, [], now);
    expect(result.get("alt")).toBe("anna");
    expect(result.get("mittel")).toBe("tom");
    expect(result.get("jung")).toBe("eva");
  });

  it("Kaffeehelden: nur wer in 30 Tagen etwas erledigt hat, absteigend", () => {
    const events = [clean("tom", 1), clean("tom", 2), clean("anna", 3), clean("eva", 40)];
    expect(computeHeroes(members, events, now)).toEqual([
      { member_id: "tom", tasks_done_30d: 2 },
      { member_id: "anna", tasks_done_30d: 1 },
    ]);
  });
});
