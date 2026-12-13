/**
 * Vorschläge für die Auswahl "Einkauf eintragen".
 * Eine neue Kasse hat noch keine eigenen Produkte; damit die Auswahl nicht
 * leer ist, bieten wir die üblichen Einkäufe einer Kaffeekasse an.
 * Ein Produkt entsteht erst in der Datenbank, wenn es zum ersten Mal gebucht wird.
 */
export const DEFAULT_PURCHASE_CATEGORIES = [
  "Bohnen",
  "Milch",
  "Hafermilch",
  "Zucker",
  "Filter",
  "Entkalker",
  "Reinigungstabletten",
] as const;

export interface PurchaseOptions {
  /** Produkte, die in dieser Kasse schon gebucht wurden. */
  own: string[];
  /** Vorschläge, die es in der Kasse noch nicht gibt. */
  suggestions: string[];
}

/** Eigene Produkte zuerst, dann die Vorschläge ohne Dubletten (Groß- und Kleinschreibung egal). */
export function purchaseOptions(ownNames: readonly string[]): PurchaseOptions {
  const seen = new Set<string>();
  const own: string[] = [];
  for (const raw of ownNames) {
    const name = raw.trim();
    const key = name.toLocaleLowerCase("de");
    if (!name || seen.has(key)) continue;
    seen.add(key);
    own.push(name);
  }
  const suggestions = DEFAULT_PURCHASE_CATEGORIES.filter(
    (name) => !seen.has(name.toLocaleLowerCase("de")),
  );
  return { own, suggestions: [...suggestions] };
}
