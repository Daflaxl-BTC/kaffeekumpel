import { describe, it, expect } from "vitest";
import { formerMemberName, pickSuccessor } from "../lib/api/leave";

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
