import { describe, it, expect } from "vitest";
import { buildImpulseUserMessage, fallbackImpulse, sanitizeImpulse, IMPULSE_SYSTEM_PROMPT } from "../lib/ai/impulse";
import { aiModel, berlinDay, DEFAULT_MODEL, MAX_HINT_TOKENS } from "../lib/ai/model";

const facts = { coffees_today: 5, coffees_7d: 40, active_members: 6, open_tasks: 1, beans_days_left: 12, weekday: 2 };

describe("Tagesimpuls", () => {
  it("Textbaustein ohne Modell fasst Tassen und Putzbörse zusammen", () => {
    expect(fallbackImpulse(facts)).toBe("Heute stehen schon 5 Tassen auf der Liste, in der Putzbörse wartet eine Aufgabe.");
    expect(fallbackImpulse({ ...facts, coffees_today: 0, open_tasks: 0 })).toBe("Heute ist noch kein Kaffee eingetragen.");
    expect(fallbackImpulse({ ...facts, coffees_today: 1, open_tasks: 3 })).toBe(
      "Heute steht schon eine Tasse auf der Liste, in der Putzbörse warten 3 Aufgaben.",
    );
    expect(fallbackImpulse({ ...facts, open_tasks: 0, beans_days_left: 3 })).toContain("Bohnen gehen langsam zur Neige");
  });

  it("an das Modell gehen nur Kennzahlen, keine Namen", () => {
    const msg = buildImpulseUserMessage(facts);
    expect(Object.keys(JSON.parse(msg)).sort()).toEqual(
      ["active_members", "beans_days_left", "coffees_7d", "coffees_today", "open_tasks", "weekday"].sort(),
    );
    expect(IMPULSE_SYSTEM_PROMPT).toContain("nenne keine Namen");
  });

  it("räumt Modellantworten auf: Anführungszeichen, Gedankenstriche, Emoji, Zeilenumbrüche", () => {
    expect(sanitizeImpulse('"Ruhiger Dienstag – die Maschine läuft."')).toBe("Ruhiger Dienstag, die Maschine läuft.");
    expect(sanitizeImpulse("Guter Start ☕ in den Tag\nmit 5 Tassen.")).toBe("Guter Start in den Tag mit 5 Tassen.");
    expect(sanitizeImpulse("  ")).toBeNull();
    expect(sanitizeImpulse("ok")).toBeNull();
  });

  it("kürzt überlange Antworten auf einen Satz", () => {
    const long = "Erster Satz mit genug Inhalt für die Kasse heute. " + "Noch viel mehr Text. ".repeat(20);
    const out = sanitizeImpulse(long)!;
    expect(out.length).toBeLessThanOrEqual(181);
    expect(out.endsWith(".")).toBe(true);
  });
});

describe("Modellwahl und Tagesschlüssel", () => {
  it("Standardmodell laut Spezifikation, überschreibbar per Umgebungsvariable", () => {
    expect(DEFAULT_MODEL).toBe("claude-haiku-5-5");
    expect(aiModel({})).toBe("claude-haiku-5-5");
    expect(aiModel({ ANTHROPIC_MODEL: " claude-haiku-4-5 " })).toBe("claude-haiku-4-5");
    expect(aiModel({ ANTHROPIC_MODEL: "kaputt wert" })).toBe("claude-haiku-5-5");
    expect(MAX_HINT_TOKENS).toBeLessThanOrEqual(300);
  });

  it("Tag wechselt um Mitternacht Berliner Zeit", () => {
    expect(berlinDay(new Date("2026-12-13T22:59:59Z"))).toBe("2026-12-13");
    expect(berlinDay(new Date("2026-12-13T23:00:00Z"))).toBe("2026-12-14");
    expect(berlinDay(new Date("2026-07-01T21:59:59Z"))).toBe("2026-07-01");
    expect(berlinDay(new Date("2026-07-01T22:00:00Z"))).toBe("2026-07-02");
  });
});
