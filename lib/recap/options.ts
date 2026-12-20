/**
 * Welche Rückblicke sich auswählen lassen: ab Gründung der Kasse bis heute,
 * wie es auch der Server erlaubt (lib/recap/cache.ts, isRecapRefAllowed).
 */

const MONTH_LABELS_DE = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember",
];

export interface RecapOption {
  ref: string;
  label: string;
}

/**
 * Monate seit Gründung, höchstens die letzten 13, neueste zuerst. Der laufende
 * Monat steht mit „bis heute“ dabei. Der Server erlaubt genau diesen Bereich.
 */
export function recapMonths(groupCreatedAt: string, now: Date = new Date()): RecapOption[] {
  const created = new Date(groupCreatedAt);
  const firstIdx = created.getUTCFullYear() * 12 + created.getUTCMonth();
  const nowIdx = now.getUTCFullYear() * 12 + now.getUTCMonth();
  const out: RecapOption[] = [];
  for (let idx = nowIdx; idx >= Math.max(firstIdx, nowIdx - 12); idx--) {
    const yy = Math.floor(idx / 12);
    const mm = idx % 12;
    out.push({
      ref: `${yy}-${String(mm + 1).padStart(2, "0")}`,
      label: `${MONTH_LABELS_DE[mm]} ${yy}${idx === nowIdx ? " (bis heute)" : ""}`,
    });
  }
  return out;
}

/** Jahre seit Gründung, neueste zuerst; das laufende Jahr mit „bis heute“. */
export function recapYears(groupCreatedAt: string, now: Date = new Date()): RecapOption[] {
  const first = new Date(groupCreatedAt).getUTCFullYear();
  const current = now.getUTCFullYear();
  const out: RecapOption[] = [];
  for (let y = current; y >= Math.max(first, current - 9); y--) {
    out.push({ ref: String(y), label: y === current ? `${y} (bis heute)` : String(y) });
  }
  return out;
}

/**
 * Vorauswahl: der letzte abgeschlossene Zeitraum, sonst der laufende. Beim Jahr
 * gilt im Dezember das laufende Jahr: Dann ist Zeit für den Jahresrückblick.
 */
export function defaultRecapOption(options: RecapOption[], preferCurrent = false): RecapOption {
  if (preferCurrent) return options[0]!;
  return options[1] ?? options[0]!;
}

export function isDecember(now: Date = new Date()): boolean {
  return now.getUTCMonth() === 11;
}
