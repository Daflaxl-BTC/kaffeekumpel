"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { coffeeTimePhrase, MAX_COFFEE_TIMES, type CoffeeTime } from "@/lib/calendar/times";
import type { CalendarLinks } from "@/lib/calendar/token";
import { saveCoffeeTimesAction } from "./actions";

const DAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const DAY_NAMES = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];

const linkButton =
  "inline-flex min-h-[44px] items-center justify-center rounded-xl bg-hafer px-4 text-sm font-semibold text-espresso transition-colors hover:bg-holz-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kupfer";

interface Props {
  slug: string;
  initialTimes: CoffeeTime[];
  /** Übliche Kaffeezeit als Satz, falls es noch keine festen Zeiten gibt. */
  usualSentence: string | null;
  calendar: CalendarLinks;
}

export function CoffeeTimes({ slug, initialTimes, usualSentence, calendar }: Props) {
  const [times, setTimes] = useState(initialTimes);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [clock, setClock] = useState("09:30");
  const [pending, startTransition] = useTransition();

  function save(next: { id?: string; weekdays: number[]; start_minute: number }[], done: string) {
    startTransition(async () => {
      try {
        const res = await saveCoffeeTimesAction(slug, next);
        if (res.ok) {
          setTimes(res.times);
          toast.success(done);
        } else {
          toast.error(res.message);
        }
      } catch {
        toast.error("Das hat nicht geklappt. Bitte versuch es noch einmal.");
      }
    });
  }

  function add() {
    const [h, m] = clock.split(":").map((x) => Number.parseInt(x, 10));
    if (days.length === 0 || h === undefined || m === undefined || Number.isNaN(h) || Number.isNaN(m)) {
      toast.error("Wähl mindestens einen Wochentag und eine Uhrzeit.");
      return;
    }
    // Auf 5 Minuten runden, damit der Termin im Kalender glatt aussieht.
    const startMinute = Math.min(1435, Math.round((h * 60 + m) / 5) * 5);
    save([...times, { weekdays: [...days].sort((a, b) => a - b), start_minute: startMinute }], "Kaffeezeit eingetragen");
  }

  function toggle(day: number) {
    setDays((cur) => (cur.includes(day) ? cur.filter((d) => d !== day) : [...cur, day]));
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(calendar.https_url);
      toast.success("Adresse kopiert");
    } catch {
      toast.error("Kopieren hat nicht geklappt.");
    }
  }

  return (
    <div>
      {times.length > 0 ? (
        <ul className="mt-3 grid gap-2">
          {times.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 rounded-xl bg-crema px-4 py-2">
              <span className="text-sm font-medium text-espresso first-letter:uppercase">{coffeeTimePhrase(t)}</span>
              <button
                type="button"
                disabled={pending}
                onClick={() => save(times.filter((x) => x.id !== t.id), "Kaffeezeit entfernt")}
                className="min-h-[44px] px-2 text-sm font-medium text-nuss underline-offset-4 hover:underline disabled:opacity-50"
                aria-label={`Kaffeezeit ${coffeeTimePhrase(t)} entfernen`}
              >
                Entfernen
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-roest">
          {usualSentence
            ? `${usualSentence}. Tragt eine feste Zeit ein, dann steht sie bei allen im Kalender.`
            : "Noch keine feste Kaffeezeit. Tragt eine ein, dann steht sie bei allen im Kalender."}
        </p>
      )}

      {times.length < MAX_COFFEE_TIMES && (
        <fieldset className="mt-4 rounded-xl bg-crema p-4" disabled={pending}>
          <legend className="sr-only">Feste Kaffeezeit eintragen</legend>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Wochentage">
            {DAYS.map((label, i) => {
              const day = i + 1;
              const on = days.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={on}
                  aria-label={DAY_NAMES[i]}
                  onClick={() => toggle(day)}
                  className={`min-h-[44px] min-w-[44px] rounded-xl px-2 text-sm font-semibold transition-colors ${
                    on ? "bg-espresso text-crema" : "bg-papier text-espresso hover:bg-hafer"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="text-sm font-medium text-espresso">
              Uhrzeit
              <input
                type="time"
                step={300}
                value={clock}
                onChange={(e) => setClock(e.target.value)}
                className="mt-1 block min-h-[44px] rounded-xl border border-holz-200 bg-papier px-3 text-base text-espresso"
              />
            </label>
            <Button type="button" onClick={add} loading={pending}>
              Kaffeezeit eintragen
            </Button>
          </div>
        </fieldset>
      )}

      <div className="mt-5">
        <h3 className="text-sm font-semibold text-espresso">Im Kalender abonnieren</h3>
        <p className="mt-1 text-sm text-roest">
          Einmal abonnieren, dann stehen eure Kaffeezeiten im Kalender. Änderungen kommen bei allen an, je nach Kalender
          nach einigen Stunden.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a href={calendar.webcal_url} className={linkButton}>
            iPhone, Mac, Outlook
          </a>
          <a href={calendar.google_url} target="_blank" rel="noopener noreferrer" className={linkButton}>
            Google Kalender
          </a>
          <button type="button" onClick={copy} className={linkButton}>
            Adresse kopieren
          </button>
        </div>
        <p className="mt-2 text-xs text-roest">
          Die Adresse ist nur für eure Kasse gedacht. Wer sie kennt, sieht den Namen der Kasse und die Kaffeezeiten,
          sonst nichts.
        </p>
      </div>
    </div>
  );
}
