interface Props {
  slug: string;
}

const TABLES = [
  { art: "stand", title: "Aktueller Stand", body: "Ein Stand je Mitglied seit der letzten Abrechnung." },
  { art: "abrechnungen", title: "Abrechnungen", body: "Alle abgeschlossenen Abrechnungen mit Überweisungen und Status." },
  { art: "einkaeufe", title: "Einkäufe", body: "Alle Einkäufe mit Datum, Artikel und Betrag." },
];

/** Tabellen für die Buchhaltung (nur Verwaltung). Enthalten nirgends einzelne Kaffees. */
export function ExportCard({ slug }: Props) {
  return (
    <section className="rounded-3xl bg-papier p-5 shadow-warm" aria-labelledby="export-title">
      <h2 id="export-title" className="font-display text-xl font-semibold text-espresso">
        Tabellen für die Buchhaltung
      </h2>
      <p className="mt-1 text-sm text-roest">
        CSV-Dateien für Excel oder Numbers. Wer wann Kaffee getrunken hat, steht in keiner davon.
      </p>
      <ul className="mt-3 grid gap-2">
        {TABLES.map((t) => (
          <li key={t.art} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-crema p-4">
            <span className="min-w-0 flex-1 basis-48 text-sm">
              <span className="block font-medium text-espresso">{t.title}</span>
              <span className="text-roest">{t.body}</span>
            </span>
            <a
              href={`/api/v1/groups/${slug}/export?art=${t.art}`}
              className="inline-flex min-h-[44px] items-center rounded-xl bg-hafer px-4 text-sm font-semibold text-espresso shadow-[inset_0_0_0_1px_rgba(166,124,82,0.28)] transition-colors hover:bg-holz-200"
            >
              Herunterladen
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
