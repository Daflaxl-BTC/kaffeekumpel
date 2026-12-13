/**
 * Erzeugt Codes für NFC-/QR-Schilder (SPEC 2.2).
 *
 * Aufruf (vite-node kommt mit vitest, keine neue Abhängigkeit):
 *
 *   npx vite-node scripts/tags/generate.ts -- --count 50 --batch 2026-12-pilot
 *   npx vite-node scripts/tags/generate.ts -- --count 50 --batch 2026-12-pilot --out ./tags-out
 *
 * Ohne --out: SQL-Insert und CSV nacheinander nach stdout.
 * Mit --out:  schreibt <out>/tags-<batch>.sql und <out>/tags-<batch>.csv.
 *
 * Das SQL im Supabase-SQL-Editor ausführen, die CSV (code,url) geht an den
 * Hersteller. Die erzeugten Dateien NICHT ins Repo einchecken.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildTagCsv, buildTagInsertSql, generateTagCodes, isValidBatch, TAG_BASE_URL } from "../../lib/tags";

interface Args {
  count: number;
  batch: string;
  out: string | null;
  baseUrl: string;
}

function parseArgs(argv: string[]): Args {
  const get = (name: string): string | null => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 && i + 1 < argv.length ? argv[i + 1]! : null;
  };
  const count = Number.parseInt(get("count") ?? "", 10);
  const batch = get("batch") ?? "";
  if (!Number.isInteger(count) || count < 1 || count > 100_000) {
    throw new Error("--count <1..100000> fehlt oder ist ungültig");
  }
  if (!isValidBatch(batch)) {
    throw new Error("--batch <name> fehlt oder enthält unzulässige Zeichen (erlaubt: A-Z a-z 0-9 . _ -)");
  }
  return { count, batch, out: get("out"), baseUrl: get("base-url") ?? TAG_BASE_URL };
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const codes = generateTagCodes(args.count);
  const sql = buildTagInsertSql(codes, args.batch);
  const csv = buildTagCsv(codes, args.baseUrl);

  if (args.out) {
    mkdirSync(args.out, { recursive: true });
    const sqlPath = join(args.out, `tags-${args.batch}.sql`);
    const csvPath = join(args.out, `tags-${args.batch}.csv`);
    writeFileSync(sqlPath, sql, "utf8");
    writeFileSync(csvPath, csv, "utf8");
    process.stderr.write(`${codes.length} Codes erzeugt\n  ${sqlPath}\n  ${csvPath}\n`);
    return;
  }
  process.stdout.write(`-- ===== SQL =====\n${sql}\n-- ===== CSV =====\n${csv}`);
}

try {
  main();
} catch (err) {
  process.stderr.write(`Fehler: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
}
