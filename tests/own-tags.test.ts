import { describe, it, expect } from "vitest";
import { DIY_TAGS_MAX_ACTIVE, DIY_TAGS_PER_DAY, decideDiyTagCreation } from "../lib/api/tags";
import { tagUrl } from "../lib/tags";

describe("Eigene Schilder", () => {
  it("anlegen erlaubt, solange beide Grenzen frei sind", () => {
    expect(decideDiyTagCreation(0, 0)).toBe("ok");
    expect(decideDiyTagCreation(DIY_TAGS_MAX_ACTIVE - 1, DIY_TAGS_PER_DAY - 1)).toBe("ok");
  });

  it("zu viele aktive Schilder gehen vor der Tagesgrenze", () => {
    expect(decideDiyTagCreation(DIY_TAGS_MAX_ACTIVE, 0)).toBe("too_many_active");
    expect(decideDiyTagCreation(DIY_TAGS_MAX_ACTIVE, DIY_TAGS_PER_DAY)).toBe("too_many_active");
  });

  it("Tagesgrenze greift", () => {
    expect(decideDiyTagCreation(3, DIY_TAGS_PER_DAY)).toBe("too_many_today");
  });

  it("Adresse für den Sticker immer mit www", () => {
    expect(tagUrl("17R6MAVW")).toBe("https://www.kaffeekumpel.eu/n/17R6MAVW");
  });
});
