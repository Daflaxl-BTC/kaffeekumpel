/**
 * Tabellen für Excel und Numbers: Semikolon, Dezimalkomma, UTF-8 mit
 * Kennung am Anfang, Zeilenende CRLF. So öffnet ein deutsches Excel die Datei
 * ohne Importassistent.
 *
 * Namen und Notizen stammen von Nutzern. Beginnt so ein Text mit = + - @ oder
 * einem Steuerzeichen, hielte Excel ihn für eine Formel; ein vorangestelltes
 * Hochkomma verhindert das. Zahlen und Daten kommen aus dem Code und bleiben.
 */

export type CsvCell = string | { cents: number } | { iso: string | null } | number;

const FORMULA_START = /^[=+\-@\t\r]/;

const DATE_TIME = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** 1250 → "12,50"; ohne Gleitkomma und ohne Tausenderpunkt. */
export function centsToDecimalComma(cents: number): string {
  const abs = Math.abs(Math.trunc(cents));
  return `${cents < 0 ? "-" : ""}${(abs - (abs % 100)) / 100},${String(abs % 100).padStart(2, "0")}`;
}

function quote(text: string): string {
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function csvCell(cell: CsvCell): string {
  if (typeof cell === "number") return String(cell);
  if (typeof cell === "string") return quote(FORMULA_START.test(cell) ? `'${cell}` : cell);
  if ("cents" in cell) return centsToDecimalComma(cell.cents);
  return cell.iso ? DATE_TIME.format(new Date(cell.iso)) : "";
}

export function toCsv(header: string[], rows: CsvCell[][]): string {
  return `\uFEFF${[header, ...rows].map((r) => r.map(csvCell).join(";")).join("\r\n")}\r\n`;
}
