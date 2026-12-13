/** Zustand des Formulars "Kasse anlegen" (geteilt von Server-Action und Formular). */

export interface CreateGroupFieldErrors {
  groupName?: string;
  myName?: string;
  coffeePrice?: string;
}

export interface CreateGroupState {
  status: "idle" | "error" | "created";
  /** Kürzel der neuen Kasse, sobald sie angelegt ist. */
  slug?: string;
  /** Allgemeine Fehlermeldung (z. B. Datenbank nicht erreichbar). */
  message?: string;
  fieldErrors?: CreateGroupFieldErrors;
}

export const INITIAL_CREATE_GROUP_STATE: CreateGroupState = { status: "idle" };

export const PRICE_PRESETS_CENTS = [30, 40, 50] as const;

/** 30 → "0.30" (Punkt, für das Schema) ohne Gleitkomma-Rechnung. */
export function centsToDecimalString(cents: number): string {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

/** 30 → "0,30 €" */
export function centsToEuroLabel(cents: number): string {
  return `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, "0")} €`;
}

/**
 * "0,35", "0.35", "1", "1,5" → Cents als ganze Zahl. Ungültig → null.
 * Rein über Ziffern, keine Gleitkomma-Rechnung.
 */
export function parsePriceToCents(raw: string): number | null {
  const m = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(raw.trim().replace(/\s*€$/, ""));
  if (!m) return null;
  const euros = Number.parseInt(m[1]!, 10);
  const centPart = m[2] ? Number.parseInt(m[2].padEnd(2, "0"), 10) : 0;
  const cents = euros * 100 + centPart;
  if (cents > 10000) return null;
  return cents;
}
