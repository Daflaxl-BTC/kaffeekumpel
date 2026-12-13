/**
 * Kleine Formatierer für die Kassenansicht. Rein und ohne Uhr, damit Server
 * und Browser dasselbe rendern.
 */

/** "12,50" / "12.5" / "12" → 1250. null bei ungültiger Eingabe. Kein Gleitkomma. */
export function parseEuroToCents(input: string): number | null {
  const m = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(input.trim().replace(/\s*€$/, ""));
  if (!m) return null;
  const euros = Number.parseInt(m[1]!, 10);
  const frac = m[2] ?? "";
  const cents = frac.length === 0 ? 0 : Number.parseInt(frac.padEnd(2, "0"), 10);
  return euros * 100 + cents;
}

/** 1250 → "12,50" (für Eingabefelder, ohne Währungszeichen). */
export function centsToEuroInput(cents: number): string {
  const abs = Math.abs(Math.trunc(cents));
  const euros = (abs - (abs % 100)) / 100;
  return `${cents < 0 ? "-" : ""}${euros},${String(abs % 100).padStart(2, "0")}`;
}

/** "1 Tasse", "3 Tassen" */
export function formatCups(cups: number): string {
  return cups === 1 ? "1 Tasse" : `${cups} Tassen`;
}

/** Positive ganze Zahl aus einem Eingabefeld, sonst null. */
export function parsePositiveInt(input: string): number | null {
  const t = input.trim();
  if (!/^\d{1,9}$/.test(t)) return null;
  return Number.parseInt(t, 10);
}

/**
 * Restdauer grob und gut lesbar: "5 Min", "3 Std 12 Min", "2 Tagen 3 Std".
 * Die Angabe steht in allen Sätzen nach "in" ("Wieder fällig in 7 Tagen."),
 * deshalb im Dativ: "1 Tag", aber "2 Tagen".
 */
export function formatDuration(ms: number): string {
  const totalMin = Math.max(1, Math.ceil(ms / 60_000));
  if (totalMin < 60) return `${totalMin} Min`;
  const totalHours = (totalMin - (totalMin % 60)) / 60;
  const min = totalMin % 60;
  if (totalHours < 24) return min === 0 ? `${totalHours} Std` : `${totalHours} Std ${min} Min`;
  const days = (totalHours - (totalHours % 24)) / 24;
  const hours = totalHours % 24;
  const dayWord = days === 1 ? "Tag" : "Tagen";
  return hours === 0 ? `${days} ${dayWord}` : `${days} ${dayWord} ${hours} Std`;
}

const CLOCK = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  hour: "2-digit",
  minute: "2-digit",
});
const DAY_CLOCK = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** "14:30" in deutscher Zeit. */
export function formatClock(iso: string): string {
  return CLOCK.format(new Date(iso));
}

/** "Di., 14:30" in deutscher Zeit. */
export function formatDayClock(iso: string): string {
  return DAY_CLOCK.format(new Date(iso));
}
