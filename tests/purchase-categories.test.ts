import { describe, expect, it } from "vitest";
import { DEFAULT_PURCHASE_CATEGORIES, purchaseOptions } from "@/lib/purchase-categories";

describe("purchaseOptions", () => {
  it("bietet einer neuen Kasse alle Vorschläge an", () => {
    const o = purchaseOptions([]);
    expect(o.own).toEqual([]);
    expect(o.suggestions).toEqual([...DEFAULT_PURCHASE_CATEGORIES]);
    expect(o.suggestions[0]).toBe("Bohnen");
  });

  it("zeigt eigene Produkte zuerst und wiederholt sie nicht als Vorschlag", () => {
    const o = purchaseOptions(["bohnen", "Kekse"]);
    expect(o.own).toEqual(["bohnen", "Kekse"]);
    expect(o.suggestions).not.toContain("Bohnen");
    expect(o.suggestions).toContain("Milch");
  });

  it("entfernt leere Namen und Dubletten", () => {
    const o = purchaseOptions(["Milch", " milch ", ""]);
    expect(o.own).toEqual(["Milch"]);
  });
});
