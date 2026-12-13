/**
 * Erkennt Datenbankfehler, die bedeuten: "Die Relaunch-Migrationen sind noch
 * nicht eingespielt". SPEC 0 verlangt, dass der Code dann weiterläuft und die
 * neuen Funktionen still ausblendet statt mit 500 zu antworten.
 */

interface DbErrorLike {
  code?: string | null;
  message?: string | null;
}

const SCHEMA_MISSING_CODES = new Set([
  "42P01", // undefined_table
  "42703", // undefined_column
  "PGRST204", // Spalte nicht im Schema-Cache
  "PGRST205", // Tabelle nicht im Schema-Cache
  "PGRST200", // Beziehung nicht im Schema-Cache
]);

export function isSchemaMissing(error: DbErrorLike | null | undefined): boolean {
  if (!error) return false;
  if (error.code && SCHEMA_MISSING_CODES.has(error.code)) return true;
  const msg = (error.message ?? "").toLowerCase();
  return (
    msg.includes("schema cache") ||
    (msg.includes("does not exist") && (msg.includes("relation") || msg.includes("column")))
  );
}

/** Enum-Wert fehlt noch (z. B. event_type 'round'). */
export function isEnumValueMissing(error: DbErrorLike | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "22P02") return true;
  return (error.message ?? "").toLowerCase().includes("invalid input value for enum");
}
