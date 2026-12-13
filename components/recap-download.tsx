"use client";

import { useMemo, useState } from "react";

type Period = "month" | "year";

interface Props {
  slug: string;
}

const MONTH_LABELS_DE = [
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember",
];

/** Die letzten 12 abgeschlossenen Monate (ref + Label). */
function recentMonths(): Array<{ ref: string; label: string }> {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const out: Array<{ ref: string; label: string }> = [];
  for (let i = 1; i <= 12; i++) {
    const d = new Date(Date.UTC(y, m - i, 1));
    const yy = d.getUTCFullYear();
    const mm = d.getUTCMonth();
    out.push({
      ref: `${yy}-${String(mm + 1).padStart(2, "0")}`,
      label: `${MONTH_LABELS_DE[mm]} ${yy}`,
    });
  }
  return out;
}

function recentYears(): Array<{ ref: string; label: string }> {
  const y = new Date().getUTCFullYear();
  return [y - 1, y - 2, y - 3].map((yr) => ({ ref: String(yr), label: String(yr) }));
}

const toggleBase =
  "min-h-[44px] rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kupfer";

/**
 * Monats- und Jahresrückblick. Öffnet eine druckbare Seite in einem neuen Tab;
 * der Browser druckt sie oder sichert sie als PDF. Bewusst kein PDF vom
 * Server: Chromium startet auf Vercel nicht verlässlich.
 */
export function RecapDownload({ slug }: Props) {
  const [period, setPeriod] = useState<Period>("month");
  const months = useMemo(recentMonths, []);
  const years = useMemo(recentYears, []);
  const [ref, setRef] = useState<string>(months[0]!.ref);

  function onPeriodChange(p: Period) {
    setPeriod(p);
    setRef(p === "month" ? months[0]!.ref : years[0]!.ref);
  }

  const options = period === "month" ? months : years;
  const href = `/api/recap/${slug}?period=${period}&ref=${encodeURIComponent(ref)}&format=html`;

  return (
    <div className="rounded-2xl bg-papier p-4 shadow-sm">
      <h2 className="font-display text-xl text-espresso">Rückblick</h2>
      <p className="mt-1 text-sm text-roest">
        Kennzahlen, Verlauf, Abrechnung und ein persönlicher Satz für jede Person. Zum Ansehen, Drucken oder als PDF
        sichern.
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl bg-hafer p-1" role="group" aria-label="Zeitraum">
          <button
            type="button"
            aria-pressed={period === "month"}
            onClick={() => onPeriodChange("month")}
            className={`${toggleBase} ${period === "month" ? "bg-papier text-espresso shadow-sm" : "text-roest"}`}
          >
            Monat
          </button>
          <button
            type="button"
            aria-pressed={period === "year"}
            onClick={() => onPeriodChange("year")}
            className={`${toggleBase} ${period === "year" ? "bg-papier text-espresso shadow-sm" : "text-roest"}`}
          >
            Jahr
          </button>
        </div>

        <label htmlFor="recap-ref" className="sr-only">
          {period === "month" ? "Monat wählen" : "Jahr wählen"}
        </label>
        <select
          id="recap-ref"
          value={ref}
          onChange={(e) => setRef(e.target.value)}
          className="min-h-[44px] rounded-xl border border-holz-400 bg-papier px-3 text-sm text-espresso focus:outline-none focus:ring-2 focus:ring-kupfer"
        >
          {options.map((o) => (
            <option key={o.ref} value={o.ref}>
              {o.label}
            </option>
          ))}
        </select>

        <a
          href={href}
          target="_blank"
          rel="noopener"
          className="inline-flex min-h-[44px] items-center rounded-xl bg-nuss px-4 text-sm font-semibold text-papier transition-colors hover:bg-roest focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kupfer"
        >
          Rückblick öffnen
        </a>
      </div>

      <p className="mt-2 text-xs text-roest">Öffnet in einem neuen Tab. Das Erstellen kann einige Sekunden dauern.</p>
    </div>
  );
}
