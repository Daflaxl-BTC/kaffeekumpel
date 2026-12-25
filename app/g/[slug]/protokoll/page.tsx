import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { readSessionCookie } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { listAuditCore, type AuditView } from "@/lib/api/audit";

export const metadata = { title: "Protokoll" };

const WHEN = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Protokoll der Verwaltung: für alle Mitglieder lesbar. */
export default async function ProtokollPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const session = await readSessionCookie(slug);
  if (!session) redirect(`/g/${slug}/join`);

  let view: AuditView;
  try {
    view = await listAuditCore(session);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    if (err instanceof ApiError && err.status === 401) redirect(`/g/${slug}/join`);
    throw err;
  }

  return (
    <main className="mx-auto min-h-screen max-w-2xl px-4 pb-24 pt-6 text-espresso">
      <Link
        href={`/g/${slug}`}
        className="inline-flex min-h-[44px] items-center text-sm font-medium text-nuss underline-offset-4 hover:underline"
      >
        Zurück zur Kasse
      </Link>
      <h1 className="mt-1 font-display text-3xl font-semibold">Protokoll</h1>
      <p className="mt-1 max-w-[36rem] text-sm text-roest">
        Was an den Einstellungen, Zugängen und Abrechnungen der Kasse geändert wurde. Alle Mitglieder können das
        lesen. Einträge bleiben zwölf Monate.
      </p>

      {view.entries.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-papier p-5 text-sm text-roest shadow-warm-sm">
          {view.available ? "Noch keine Einträge. Das Protokoll beginnt mit der nächsten Änderung." : "Das Protokoll ist gerade nicht verfügbar."}
        </p>
      ) : (
        <ol className="mt-6 grid gap-2">
          {view.entries.map((e) => (
            <li key={e.id} className="rounded-xl bg-papier px-4 py-3 shadow-warm-sm">
              <p className="text-sm text-espresso [overflow-wrap:anywhere]">{e.sentence}</p>
              <p className="mt-0.5 text-xs text-roest">
                <time dateTime={e.created_at}>{WHEN.format(new Date(e.created_at))} Uhr</time>
              </p>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
