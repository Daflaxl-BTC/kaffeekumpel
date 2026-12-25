"use client";

import { useMemo, useState } from "react";
import { defaultRecapOption, isDecember, recapMonths, recapYears } from "@/lib/recap/options";

type Period = "month" | "year";

interface Props {
  slug: string;
  /** Gründung der Kasse (ISO). Davor gibt es keinen Rückblick. */
  groupCreatedAt: string;
  officeMode?: boolean;
}

const toggleBase =
  "min-h-[44px] rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kupfer";

/**
 * Monats- und Jahresrückblick. Öffnet eine druckbare Seite in einem neuen Tab;
 * der Browser druckt sie oder sichert sie als PDF. Bewusst kein PDF vom
 * Server: Chromium startet auf Vercel nicht verlässlich.
 */
export function RecapDownload({ slug, groupCreatedAt, officeMode = false }: Props) {
  const [period, setPeriod] = useState<Period>("month");
  const months = useMemo(() => recapMonths(groupCreatedAt), [groupCreatedAt]);
  const years = useMemo(() => recapYears(groupCreatedAt), [groupCreatedAt]);
  const [ref, setRef] = useState<string>(defaultRecapOption(months).ref);

  function onPeriodChange(p: Period) {
    setPeriod(p);
    setRef(p === "month" ? defaultRecapOption(months).ref : defaultRecapOption(years, isDecember()).ref);
  }

  const options = period === "month" ? months : years;
  const href = `/api/recap/${slug}?period=${period}&ref=${encodeURIComponent(ref)}&format=html`;

  return (
    <div className="rounded-3xl bg-papier p-5 shadow-warm">
      <h2 className="kk-h3 text-espresso">Rückblick</h2>
      <p className="mt-1 text-sm text-roest">
        {officeMode
          ? "Kennzahlen und Verlauf der Kasse, dazu eine Karte nur für dich. Zum Ansehen, Drucken oder als PDF sichern."
          : "Kennzahlen, Verlauf, Abrechnung und ein persönlicher Satz für jede Person. Zum Ansehen, Drucken oder als PDF sichern."}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl bg-hafer p-1" role="group" aria-label="Zeitraum">
          <button
            type="button"
            aria-pressed={period === "month"}
            onClick={() => onPeriodChange("month")}
            className={`${toggleBase} ${period === "month" ? "bg-papier text-espresso shadow-warm-sm" : "text-roest"}`}
          >
            Monat
          </button>
          <button
            type="button"
            aria-pressed={period === "year"}
            onClick={() => onPeriodChange("year")}
            className={`${toggleBase} ${period === "year" ? "bg-papier text-espresso shadow-warm-sm" : "text-roest"}`}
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
