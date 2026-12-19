/**
 * Kalenderabo einer Kasse (iCalendar, RFC 5545): feste Kaffeezeiten als
 * wöchentliche Termine. Hat die Kasse keine eingetragen, steht dort die
 * übliche Kaffeezeit aus dem Planer.
 *
 * Bewusst ohne Namen von Mitgliedern: Der Link ist geheim, aber nicht geschützt.
 */

import { PLANNER_TIME_ZONE, type CoffeeSlot } from "@/lib/insights/planner";
import { COFFEE_TIME_MINUTES, type CoffeeTime } from "@/lib/calendar/times";

const ICS_DAY = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
const WEEKDAY_INDEX: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

function pad(n: number, len = 2): string {
  return String(n).padStart(len, "0");
}

function icsEscape(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
}

/** Zeilen länger als 75 Oktette müssen umbrochen werden; wir brechen vorsichtig nach 60 Zeichen. */
function fold(line: string): string {
  if (line.length <= 60) return line;
  const parts: string[] = [];
  for (let i = 0; i < line.length; i += 60) parts.push(line.slice(i, i + 60));
  return parts.join("\r\n ");
}

function localDate(date: Date, timeZone: string): { year: number; month: number; day: number; weekday: number } {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const map: Record<string, string> = {};
  for (const p of fmt.formatToParts(date)) map[p.type] = p.value;
  return {
    year: Number.parseInt(map.year ?? "1970", 10),
    month: Number.parseInt(map.month ?? "1", 10),
    day: Number.parseInt(map.day ?? "1", 10),
    weekday: WEEKDAY_INDEX[map.weekday ?? "Mon"] ?? 1,
  };
}

/** Erster Tag ab `from` (Ortszeit), der auf einen der Wochentage fällt. */
export function firstOccurrence(
  weekdays: number[],
  from: Date,
  timeZone: string = PLANNER_TIME_ZONE,
): { year: number; month: number; day: number } {
  const p = localDate(from, timeZone);
  let delta = 7;
  for (const wd of weekdays) delta = Math.min(delta, (wd - p.weekday + 7) % 7);
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day + (delta === 7 ? 0 : delta)));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

function clock(minuteOfDay: number): string {
  const m = ((minuteOfDay % 1440) + 1440) % 1440;
  return `${pad((m - (m % 60)) / 60)}${pad(m % 60)}00`;
}

function eventLines(opts: {
  uid: string;
  weekdays: number[];
  startMinute: number;
  anchor: Date;
  stamp: string;
  summary: string;
  description: string;
  url: string;
  tz: string;
}): string[] {
  const date = firstOccurrence(opts.weekdays, opts.anchor, opts.tz);
  const ymd = `${pad(date.year, 4)}${pad(date.month)}${pad(date.day)}`;
  return [
    "BEGIN:VEVENT",
    `UID:${opts.uid}`,
    `DTSTAMP:${opts.stamp}`,
    `DTSTART;TZID=${opts.tz}:${ymd}T${clock(opts.startMinute)}`,
    `DURATION:PT${COFFEE_TIME_MINUTES}M`,
    `RRULE:FREQ=WEEKLY;BYDAY=${opts.weekdays.map((d) => ICS_DAY[d - 1]).join(",")}`,
    `SUMMARY:${icsEscape(opts.summary)}`,
    `DESCRIPTION:${icsEscape(opts.description)}`,
    `URL:${opts.url}`,
    "TRANSP:TRANSPARENT",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsEscape(opts.summary)}`,
    "TRIGGER:-PT5M",
    "END:VALARM",
    "END:VEVENT",
  ];
}

export function buildFeedIcs(opts: {
  groupName: string;
  groupSlug: string;
  /** Adresse der Kasse, landet in der Terminbeschreibung. */
  url: string;
  times: CoffeeTime[];
  /** Übliche Kaffeezeit aus dem Planer; nur genutzt, wenn keine festen Zeiten eingetragen sind. */
  fallbackSlot: CoffeeSlot | null;
  now: Date;
  timeZone?: string;
}): string {
  const tz = opts.timeZone ?? PLANNER_TIME_ZONE;
  const stamp = opts.now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const summary = `Kaffeerunde ${opts.groupName}`;

  const events: string[] = [];
  for (const t of opts.times) {
    events.push(
      ...eventLines({
        uid: `kaffeezeit-${opts.groupSlug}-${t.id}@kaffeekumpel.eu`,
        weekdays: t.weekdays,
        startMinute: t.start_minute,
        anchor: new Date(t.created_at),
        stamp,
        summary,
        description: `Feste Kaffeezeit eurer Kasse bei Kaffeekumpel. ${opts.url}`,
        url: opts.url,
        tz,
      }),
    );
  }
  if (opts.times.length === 0 && opts.fallbackSlot) {
    const s = opts.fallbackSlot;
    events.push(
      ...eventLines({
        uid: `kaffeerunde-${opts.groupSlug}-${s.weekday}-${s.start_minute}@kaffeekumpel.eu`,
        weekdays: [s.weekday],
        startMinute: s.start_minute,
        anchor: opts.now,
        stamp,
        summary,
        description: `Eure übliche Kaffeezeit laut Kaffeekumpel. ${opts.url}`,
        url: opts.url,
        tz,
      }),
    );
  }

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Kaffeekumpel//Kaffeezeiten//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsEscape(summary)}`,
    `X-WR-CALDESC:${icsEscape("Feste Kaffeezeiten eurer Kasse bei Kaffeekumpel")}`,
    `X-WR-TIMEZONE:${tz}`,
    // Kalender fragen von sich aus nur alle paar Stunden nach; das ist ein Wunsch, kein Befehl.
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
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
    ...events,
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
