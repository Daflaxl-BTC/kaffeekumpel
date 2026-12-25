/**
 * NFC-/QR-Schilder (SPEC 2.2): feste Adresse https://www.kaffeekumpel.eu/n/<code>.
 * Mit www, weil nur dort die Datei für Universal Links ohne Weiterleitung liegt.
 *
 * code: 8 Zeichen Crockford-Base32, Großbuchstaben, ohne I, L, O, U.
 * 32^8 ≈ 1,1 Billionen Möglichkeiten: nicht erratbar, trotzdem abtippbar.
 */

// Relativ statt "@/": scripts/tags/generate.ts lädt diese Datei ohne den Alias aus tsconfig.
import { SITE_URL } from "./site";

export const TAG_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const TAG_CODE_LENGTH = 8;
export const TAG_BASE_URL = SITE_URL;

const TAG_RE = /^[0-9A-HJKMNP-TV-Z]{8}$/;

export type RandomBytes = (size: number) => Uint8Array;

const defaultRandom: RandomBytes = (size) => {
  const arr = new Uint8Array(size);
  crypto.getRandomValues(arr);
  return arr;
};

/** Ein zufälliger Code. 256 ist durch 32 teilbar, `% 32` ist also gleichverteilt. */
export function generateTagCode(random: RandomBytes = defaultRandom): string {
  const bytes = random(TAG_CODE_LENGTH);
  let out = "";
  for (let i = 0; i < TAG_CODE_LENGTH; i++) out += TAG_ALPHABET[bytes[i]! % 32];
  return out;
}

/** N eindeutige Codes (ohne Dubletten untereinander und gegen `existing`). */
export function generateTagCodes(
  count: number,
  existing: Iterable<string> = [],
  random: RandomBytes = defaultRandom,
): string[] {
  if (!Number.isInteger(count) || count < 1 || count > 100_000) {
    throw new RangeError("Anzahl muss zwischen 1 und 100000 liegen");
  }
  const seen = new Set(existing);
  const out: string[] = [];
  let attempts = 0;
  while (out.length < count) {
    if (++attempts > count * 20 + 100) throw new Error("Zufallsquelle liefert zu viele Dubletten");
    const code = generateTagCode(random);
    if (seen.has(code)) continue;
    seen.add(code);
    out.push(code);
  }
  return out;
}

/** Tippfehler verzeihen: Kleinbuchstaben, I/L → 1, O → 0, Trennzeichen raus. */
export function normalizeTagCode(input: string): string {
  return input
    .trim()
    .toUpperCase()
    .replace(/[\s\-_.]/g, "")
    .replace(/[IL]/g, "1")
    .replace(/O/g, "0");
}

export function isValidTagCode(code: string): boolean {
  return TAG_RE.test(code);
}

/** Normalisiert und prüft; null bei ungültiger Eingabe. */
export function parseTagCode(input: string): string | null {
  if (typeof input !== "string" || input.length > 40) return null;
  const code = normalizeTagCode(input);
  return isValidTagCode(code) ? code : null;
}

export function tagUrl(code: string, baseUrl: string = TAG_BASE_URL): string {
  return `${baseUrl.replace(/\/+$/, "")}/n/${code}`;
}

const BATCH_RE = /^[A-Za-z0-9._-]{1,60}$/;

export function isValidBatch(batch: string): boolean {
  return BATCH_RE.test(batch);
}

/** SQL für den Supabase-Editor. Codes und Batch sind auf sichere Zeichen geprüft. */
export function buildTagInsertSql(codes: string[], batch: string): string {
  if (!isValidBatch(batch)) throw new Error("Batch-Name: nur Buchstaben, Ziffern, Punkt, Unterstrich, Bindestrich (max 60)");
  for (const c of codes) if (!isValidTagCode(c)) throw new Error(`Ungültiger Code: ${c}`);
  if (codes.length === 0) throw new Error("Keine Codes");
  const rows = codes.map((c) => `  ('${c}', '${batch}')`).join(",\n");
  return [
    `-- Kaffeekumpel Schilder, Batch ${batch}, ${codes.length} Codes`,
    "insert into public.tags (code, batch) values",
    rows,
    "on conflict (code) do nothing;",
    "",
  ].join("\n");
}

/** CSV (code,url) für den Hersteller. */
export function buildTagCsv(codes: string[], baseUrl: string = TAG_BASE_URL): string {
  const lines = ["code,url", ...codes.map((c) => `${c},${tagUrl(c, baseUrl)}`)];
  return lines.join("\n") + "\n";
}
