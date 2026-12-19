import { describe, it, expect } from "vitest";
import { formerMemberName, leaveBlockers, pickSuccessor, type LeaveFacts } from "../lib/api/leave";

describe("formerMemberName", () => {
  it("enthält nichts Persönliches und bleibt je Mitglied unterscheidbar", () => {
    expect(formerMemberName("3f9a1c2e-0000-4000-8000-000000000001")).toBe("Ehemaliges Mitglied 3F9A");
    expect(formerMemberName("ab12cd34-0000-4000-8000-000000000002")).toBe("Ehemaliges Mitglied AB12");
    expect(formerMemberName("3f9a1c2e-0000-4000-8000-000000000001").length).toBeLessThanOrEqual(50);
  });
});

describe("pickSuccessor", () => {
  const anna = { id: "a", role: "member" as const, created_at: "2026-01-01T00:00:00Z" };
  const bernd = { id: "b", role: "member" as const, created_at: "2026-02-01T00:00:00Z" };
  const clara = { id: "c", role: "admin" as const, created_at: "2026-03-01T00:00:00Z" };

  it("übergibt an das dienstälteste Mitglied, wenn die einzige Verwalterin geht", () => {
    expect(pickSuccessor("admin", [bernd, anna])).toBe("a");
  });

  it("ändert nichts, solange eine andere Verwalterin bleibt", () => {
    expect(pickSuccessor("admin", [anna, clara])).toBe(null);
  });

  it("ändert nichts, wenn ein einfaches Mitglied geht oder die Kasse leer wird", () => {
    expect(pickSuccessor("member", [anna, bernd])).toBe(null);
    expect(pickSuccessor("admin", [])).toBe(null);
  });
});

describe("leaveBlockers: erst zahlen, dann gehen", () => {
  const clean: LeaveFacts = { othersActive: 2, openDebtCents: 0, balanceCents: 0, kasseHeldCents: 0, currency: "EUR" };

  it("lässt gehen, wer nichts offen hat", () => {
    expect(leaveBlockers(clean)).toEqual([]);
  });

  it("hält auf, wer eine Überweisung aus einer Abrechnung noch nicht gezahlt hat", () => {
    const out = leaveBlockers({ ...clean, openDebtCents: 520 });
    expect(out).toHaveLength(1);
    expect(out[0]).toContain("5,20");
    expect(out[0]).toContain("zahle zuerst");
  });

  it("hält auf, wer im laufenden Zeitraum im Minus ist", () => {
    const out = leaveBlockers({ ...clean, balanceCents: -40 });
    expect(out).toHaveLength(1);
    expect(out[0]).toContain("0,40");
    expect(out[0]).toContain("Abrechnung abschließen");
  });

  it("hält auf, wer Kassengeld verwahrt, und sagt, wie die Übergabe geht", () => {
    const out = leaveBlockers({ ...clean, kasseHeldCents: 80 });
    expect(out).toHaveLength(1);
    expect(out[0]).toContain("0,80");
    expect(out[0]).toContain("übergib");
  });

  it("nennt alle offenen Posten auf einmal", () => {
    expect(leaveBlockers({ ...clean, openDebtCents: 100, balanceCents: -40, kasseHeldCents: 80 })).toHaveLength(3);
  });

  it("ein Guthaben hindert nicht: Darauf darf man verzichten", () => {
    expect(leaveBlockers({ ...clean, balanceCents: 300 })).toEqual([]);
  });

  it("wer allein in der Kasse ist, schuldet niemandem etwas", () => {
    expect(leaveBlockers({ ...clean, othersActive: 0, openDebtCents: 100, balanceCents: -40, kasseHeldCents: 80 })).toEqual([]);
  });

  it("die Sätze kommen ohne Gedankenstriche aus", () => {
    const text = leaveBlockers({ ...clean, openDebtCents: 100, balanceCents: -40, kasseHeldCents: 80 }).join(" ");
    expect(text).not.toMatch(/[–—]/);
  });
});
