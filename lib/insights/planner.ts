/**
 * Kaffeerunden-Planer (SPEC 2.6), ohne Modell:
 * häufigstes 30-Minuten-Fenster je Wochentag der letzten 30 Tage.
 *
 * Zeitzone: Kassen sind bisher deutschsprachig, wir rechnen in Europe/Berlin.
 */

export const PLANNER_WINDOW_DAYS = 30;
export const PLANNER_SLOT_MINUTES = 30;
export const PLANNER_MIN_COUNT = 3;
export const PLANNER_TIME_ZONE = "Europe/Berlin";

const DAY_MS = 86_400_000;

export interface PlannerEvent {
  type: string;
  created_at: string;
}

export interface CoffeeSlot {
  /** ISO-Wochentag: 1 = Montag … 7 = Sonntag. */
  weekday: number;
  /** Beginn des Fensters in Minuten seit Mitternacht (Ortszeit). */
  start_minute: number;
  /** Kaffees in diesem Fenster in den letzten 30 Tagen. */
  count: number;
}

export interface CoffeePlan {
  /** Index 0 = Montag … 6 = Sonntag; null, wenn zu wenig Daten. */
  by_weekday: (CoffeeSlot | null)[];
  /** Stärkstes Fenster über alle Wochentage. */
  best: CoffeeSlot | null;
}

const WEEKDAY_INDEX: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
const WEEKDAY_ADVERB = ["montags", "dienstags", "mittwochs", "donnerstags", "freitags", "samstags", "sonntags"];
const ICS_DAY = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];

interface LocalParts {
  year: number;
  month: number;
  day: number;
  weekday: number;
  minuteOfDay: number;
}

function makeFormatter(timeZone: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

function localParts(fmt: Intl.DateTimeFormat, date: Date): LocalParts {
  const map: Record<string, string> = {};
  for (const p of fmt.formatToParts(date)) map[p.type] = p.value;
  const hour = Number.parseInt(map.hour ?? "0", 10) % 24;
  const minute = Number.parseInt(map.minute ?? "0", 10);
  return {
    year: Number.parseInt(map.year ?? "1970", 10),
    month: Number.parseInt(map.month ?? "1", 10),
    day: Number.parseInt(map.day ?? "1", 10),
    weekday: WEEKDAY_INDEX[map.weekday ?? "Mon"] ?? 1,
    minuteOfDay: hour * 60 + minute,
  };
}

export function planCoffeeTimes(
  events: PlannerEvent[],
  now: Date,
  timeZone: string = PLANNER_TIME_ZONE,
): CoffeePlan {
  const fmt = makeFormatter(timeZone);
  const nowMs = now.getTime();
  const from = nowMs - PLANNER_WINDOW_DAYS * DAY_MS;
  // counts[weekday-1][slot]
  const slotsPerDay = (24 * 60) / PLANNER_SLOT_MINUTES;
  const counts: number[][] = Array.from({ length: 7 }, () => new Array<number>(slotsPerDay).fill(0));

  for (const e of events) {
    if (e.type !== "coffee") continue;
    const t = Date.parse(e.created_at);
    if (!Number.isFinite(t) || t <= from || t > nowMs) continue;
    const p = localParts(fmt, new Date(t));
    const slot = (p.minuteOfDay - (p.minuteOfDay % PLANNER_SLOT_MINUTES)) / PLANNER_SLOT_MINUTES;
    counts[p.weekday - 1]![slot]! += 1;
  }

  const byWeekday: (CoffeeSlot | null)[] = counts.map((row, i) => {
    let bestSlot = -1;
    let bestCount = 0;
    row.forEach((c, slot) => {
      if (c > bestCount) {
        bestCount = c;
        bestSlot = slot;
      }
    });
    if (bestSlot < 0 || bestCount < PLANNER_MIN_COUNT) return null;
    return { weekday: i + 1, start_minute: bestSlot * PLANNER_SLOT_MINUTES, count: bestCount };
  });

  let best: CoffeeSlot | null = null;
  for (const s of byWeekday) {
    if (s && (!best || s.count > best.count)) best = s;
  }
  return { by_weekday: byWeekday, best };
}

/** 570 → "9:30" */
export function formatSlotTime(startMinute: number): string {
  const h = (startMinute - (startMinute % 60)) / 60;
  const m = startMinute % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
}

/** "Eure übliche Kaffeezeit: dienstags gegen 9:30" */
export function plannerSentence(slot: CoffeeSlot): string {
  return `Eure übliche Kaffeezeit: ${WEEKDAY_ADVERB[slot.weekday - 1]} gegen ${formatSlotTime(slot.start_minute)}`;
}

/** Nächstes Datum (Ortszeit) mit diesem Wochentag; heute nur, wenn die Zeit noch bevorsteht. */
export function nextOccurrence(
  slot: CoffeeSlot,
  now: Date,
  timeZone: string = PLANNER_TIME_ZONE,
): { year: number; month: number; day: number } {
  const p = localParts(makeFormatter(timeZone), now);
  let delta = (slot.weekday - p.weekday + 7) % 7;
  if (delta === 0 && p.minuteOfDay >= slot.start_minute) delta = 7;
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day + delta));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

function pad(n: number, len = 2): string {
  return String(n).padStart(len, "0");
}

function icsEscape(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
}

/**
 * Kalenderdatei für die wöchentliche Kaffeerunde (15 Minuten, wiederkehrend).
 * Enthält bewusst keine Namen, nur den Namen der Kasse.
 */
export function buildRoundIcs(opts: {
  slot: CoffeeSlot;
  groupName: string;
  groupSlug: string;
  url: string;
  now: Date;
  timeZone?: string;
}): string {
  const tz = opts.timeZone ?? PLANNER_TIME_ZONE;
  const date = nextOccurrence(opts.slot, opts.now, tz);
  const startH = (opts.slot.start_minute - (opts.slot.start_minute % 60)) / 60;
  const startM = opts.slot.start_minute % 60;
  const endTotal = opts.slot.start_minute + 15;
  const endH = (endTotal - (endTotal % 60)) / 60;
  const endM = endTotal % 60;
  const ymd = `${pad(date.year, 4)}${pad(date.month)}${pad(date.day)}`;
  const stamp = opts.now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Kaffeekumpel//Kaffeerunde//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    // Europe/Berlin: MEZ/MESZ nach den EU-Regeln seit 1996
    "BEGIN:VTIMEZONE",
    `TZID:${tz}`,
    "BEGIN:DAYLIGHT",
    "TZOFFSETFROM:+0100",
    "TZOFFSETTO:+0200",
    "TZNAME:CEST",
    "DTSTART:19700329T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
    "END:DAYLIGHT",
    "BEGIN:STANDARD",
    "TZOFFSETFROM:+0200",
    "TZOFFSETTO:+0100",
    "TZNAME:CET",
    "DTSTART:19701025T030000",
    "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
    "END:STANDARD",
    "END:VTIMEZONE",
    "BEGIN:VEVENT",
    `UID:kaffeerunde-${opts.groupSlug}-${opts.slot.weekday}-${opts.slot.start_minute}@kaffeekumpel.eu`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=${tz}:${ymd}T${pad(startH)}${pad(startM)}00`,
    `DTEND;TZID=${tz}:${ymd}T${pad(endH % 24)}${pad(endM)}00`,
    `RRULE:FREQ=WEEKLY;BYDAY=${ICS_DAY[opts.slot.weekday - 1]}`,
    `SUMMARY:${icsEscape(`Kaffeerunde ${opts.groupName}`)}`,
    `DESCRIPTION:${icsEscape(`Eure übliche Kaffeezeit laut Kaffeekumpel. ${opts.url}`)}`,
    `URL:${opts.url}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.join("\r\n") + "\r\n";
}
