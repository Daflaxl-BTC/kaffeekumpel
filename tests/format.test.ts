import { describe, it, expect } from "vitest";
import {
  centsToEuroInput,
  formatClock,
  formatCups,
  formatDuration,
  parseEuroToCents,
  parsePositiveInt,
} from "../lib/format";

describe("Geldeingaben ohne Gleitkomma", () => {
  it("liest Komma und Punkt", () => {
    expect(parseEuroToCents("12,50")).toBe(1250);
    expect(parseEuroToCents("12.5")).toBe(1250);
    expect(parseEuroToCents("399")).toBe(39900);
    expect(parseEuroToCents("0,05")).toBe(5);
    expect(parseEuroToCents(" 18,99 € ")).toBe(1899);
    expect(parseEuroToCents("0,3")).toBe(30);
    // klassische Gleitkomma-Falle: 19,99 * 100 = 1998,9999…
    expect(parseEuroToCents("19,99")).toBe(1999);
    expect(parseEuroToCents("1,15")).toBe(115);
  });

  it("lehnt Unsinn ab", () => {
    for (const bad of ["", "abc", "-5", "1,234", "1e3", "12,", ",50", "1.000,00", "99999999"]) {
      expect(parseEuroToCents(bad)).toBeNull();
    }
  });

  it("formatiert Cents für Eingabefelder", () => {
    expect(centsToEuroInput(1250)).toBe("12,50");
    expect(centsToEuroInput(5)).toBe("0,05");
    expect(centsToEuroInput(39900)).toBe("399,00");
  });

  it("ganze Zahlen und Tassen", () => {
    expect(parsePositiveInt("8000")).toBe(8000);
    expect(parsePositiveInt("8.5")).toBeNull();
    expect(parsePositiveInt("-1")).toBeNull();
    expect(formatCups(1)).toBe("1 Tasse");
    expect(formatCups(0)).toBe("0 Tassen");
    expect(formatCups(4)).toBe("4 Tassen");
  });
});

describe("Zeiten", () => {
  it("Restdauer", () => {
    expect(formatDuration(1)).toBe("1 Min");
    expect(formatDuration(5 * 60_000)).toBe("5 Min");
    expect(formatDuration(60 * 60_000)).toBe("1 Std");
    expect(formatDuration(3 * 3_600_000 + 12 * 60_000)).toBe("3 Std 12 Min");
    expect(formatDuration(24 * 3_600_000)).toBe("1 Tag");
    expect(formatDuration(51 * 3_600_000)).toBe("2 Tagen 3 Std");
    expect(formatDuration(7 * 24 * 3_600_000)).toBe("7 Tagen");
    expect(formatDuration(27 * 3_600_000)).toBe("1 Tag 3 Std");
    expect(formatDuration(-5)).toBe("1 Min");
  });

  it("Uhrzeit in deutscher Zeit", () => {
    expect(formatClock("2026-12-15T13:30:00Z")).toBe("14:30");
    expect(formatClock("2026-07-15T13:30:00Z")).toBe("15:30");
  });
});
