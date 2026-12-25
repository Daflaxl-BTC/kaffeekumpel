import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** 520 → "5,20 €" */
export function formatEuro(cents: number, currency = "EUR"): string {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
  }).format(cents / 100);
}

export function relativeTimeDE(date: Date, now: Date = new Date()): string {
  const diffSec = Math.round((date.getTime() - now.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat("de", { numeric: "auto" });
  const abs = Math.abs(diffSec);
  if (abs < 60) return rtf.format(Math.round(diffSec), "second");
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  return rtf.format(Math.round(diffSec / 86400), "day");
}

const BERLIN_DAY = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" });

/** Nur der Tag, nie die Uhrzeit: "heute", "gestern", "vor 3 Tagen". Gerechnet in Kalendertagen (Europe/Berlin). */
export function relativeDayDE(date: Date, now: Date = new Date()): string {
  const day = (d: Date) => Date.parse(`${BERLIN_DAY.format(d)}T00:00:00Z`);
  const diff = Math.round((day(date) - day(now)) / 86_400_000);
  return new Intl.RelativeTimeFormat("de", { numeric: "auto" }).format(diff, "day");
}
