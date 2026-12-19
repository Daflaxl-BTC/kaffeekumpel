import { describe, it, expect } from "vitest";
import {
  TAG_ALPHABET,
  buildTagCsv,
  buildTagInsertSql,
  generateTagCode,
  generateTagCodes,
  isValidBatch,
  isValidTagCode,
  normalizeTagCode,
  parseTagCode,
  tagUrl,
} from "../lib/tags";

/** Deterministische "Zufallsquelle" für Tests. */
function counterRandom(start = 0) {
  let n = start;
  return (size: number) => {
    const out = new Uint8Array(size);
    for (let i = 0; i < size; i++) out[i] = n++ % 256;
    return out;
  };
}

describe("Tag-Codes erzeugen", () => {
  it("8 Zeichen Crockford-Base32, Großbuchstaben, ohne I L O U", () => {
    for (let i = 0; i < 500; i++) {
      const code = generateTagCode();
      expect(code).toHaveLength(8);
      expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{8}$/);
      expect(code).not.toMatch(/[ILOU]/);
      expect(isValidTagCode(code)).toBe(true);
    }
  });

  it("Alphabet hat 32 eindeutige Zeichen", () => {
    expect(TAG_ALPHABET).toHaveLength(32);
    expect(new Set(TAG_ALPHABET).size).toBe(32);
  });

  it("bildet Bytes gleichverteilt auf das Alphabet ab", () => {
    expect(generateTagCode(counterRandom(0))).toBe("01234567");
    expect(generateTagCode(counterRandom(24))).toBe("RSTVWXYZ");
    expect(generateTagCode(counterRandom(32))).toBe("01234567"); // 32 % 32 = 0
  });

  it("generateTagCodes liefert genau N eindeutige Codes und meidet vorhandene", () => {
    const codes = generateTagCodes(1000);
    expect(codes).toHaveLength(1000);
    expect(new Set(codes).size).toBe(1000);

    // Quelle liefert erst zweimal denselben Code, dann einen neuen
    let call = 0;
    const repeating = (size: number) => {
      const out = new Uint8Array(size);
      out.fill(call++ < 2 ? 0 : 1);
      return out;
    };
    expect(generateTagCodes(2, [], repeating)).toEqual(["00000000", "11111111"]);
    call = 0;
    expect(generateTagCodes(1, ["00000000"], repeating)).toEqual(["11111111"]);
  });

  it("bricht ab, wenn die Zufallsquelle nur Dubletten liefert", () => {
    const stuck = (size: number) => new Uint8Array(size);
    expect(() => generateTagCodes(2, [], stuck)).toThrow();
  });

  it("lehnt unsinnige Mengen ab", () => {
    expect(() => generateTagCodes(0)).toThrow(RangeError);
    expect(() => generateTagCodes(1.5)).toThrow(RangeError);
    expect(() => generateTagCodes(100_001)).toThrow(RangeError);
  });
});

describe("Tag-Codes prüfen", () => {
  it("gültige und ungültige Codes", () => {
    expect(isValidTagCode("H3K7QP2M")).toBe(true);
    expect(isValidTagCode("H3K7QP2")).toBe(false); // zu kurz
    expect(isValidTagCode("H3K7QP2MX")).toBe(false); // zu lang
    expect(isValidTagCode("h3k7qp2m")).toBe(false); // Kleinbuchstaben nur nach Normalisierung
    expect(isValidTagCode("H3K7QP2I")).toBe(false);
    expect(isValidTagCode("H3K7QP2L")).toBe(false);
    expect(isValidTagCode("H3K7QP2O")).toBe(false);
    expect(isValidTagCode("H3K7QP2U")).toBe(false);
    expect(isValidTagCode("H3K7-P2M")).toBe(false);
    expect(isValidTagCode("")).toBe(false);
  });

  it("normalisiert Tippfehler: klein, I/L zu 1, O zu 0, Trennzeichen", () => {
    expect(normalizeTagCode(" h3k7-qp2m ")).toBe("H3K7QP2M");
    expect(normalizeTagCode("OIL00000")).toBe("01100000");
    expect(parseTagCode("h3k7 qp2m")).toBe("H3K7QP2M");
    expect(parseTagCode("h3k7qp2u")).toBeNull(); // U bleibt ungültig
    expect(parseTagCode("../../etc")).toBeNull();
    expect(parseTagCode("<script>")).toBeNull();
    expect(parseTagCode("A".repeat(41))).toBeNull();
  });

  it("baut die feste Adresse", () => {
    expect(tagUrl("H3K7QP2M")).toBe("https://www.kaffeekumpel.eu/n/H3K7QP2M");
    expect(tagUrl("H3K7QP2M", "http://localhost:3000/")).toBe("http://localhost:3000/n/H3K7QP2M");
  });
});

describe("Ausgabe für Datenbank und Hersteller", () => {
  const codes = ["H3K7QP2M", "00000001"];

  it("SQL-Insert ist idempotent und enthält nur geprüfte Werte", () => {
    const sql = buildTagInsertSql(codes, "2026-12-pilot");
    expect(sql).toContain("insert into public.tags (code, batch) values");
    expect(sql).toContain("('H3K7QP2M', '2026-12-pilot'),");
    expect(sql).toContain("('00000001', '2026-12-pilot')");
    expect(sql).toContain("on conflict (code) do nothing;");
  });

  it("lehnt gefährliche Batch-Namen und ungültige Codes ab", () => {
    expect(isValidBatch("pilot_1.a-b")).toBe(true);
    expect(isValidBatch("x'); drop table tags;--")).toBe(false);
    expect(() => buildTagInsertSql(codes, "x'); drop table tags;--")).toThrow();
    expect(() => buildTagInsertSql(["H3K7QP2'"], "ok")).toThrow();
    expect(() => buildTagInsertSql([], "ok")).toThrow();
  });

  it("CSV hat Kopfzeile code,url und eine Zeile je Code", () => {
    expect(buildTagCsv(codes)).toBe(
      "code,url\nH3K7QP2M,https://www.kaffeekumpel.eu/n/H3K7QP2M\n00000001,https://www.kaffeekumpel.eu/n/00000001\n",
    );
  });
});
