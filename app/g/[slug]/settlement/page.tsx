import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { readSessionCookie } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { assertActiveMember } from "@/lib/api/context";
import { loadCurrentPeriod, loadOpenDebts, presentPeriodFor } from "@/lib/api/settlement";
import { loadPastSettlements } from "@/lib/api/past-settlements";
import { formatEuro } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FinalizeButton } from "./finalize-button";
import { HolderSelect } from "./holder-select";
import { OpenDebts } from "./open-debts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SettlementPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ verwahrer?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  // Übergabe der Kasse: gewünschte künftige Verwahrerin (nur aktive Mitglieder zählen).
  const wantedHolder = typeof sp.verwahrer === "string" && UUID.test(sp.verwahrer) ? sp.verwahrer : null;
  const session = await readSessionCookie(slug);
  if (!session) redirect(`/g/${slug}/join`);

  let period;
  try {
    // Wer die Kasse verlassen hat, sieht die Abrechnung nicht mehr.
    await assertActiveMember(session);
    period = await loadCurrentPeriod(slug, undefined, wantedHolder);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    if (err instanceof ApiError && err.status === 401) redirect(`/g/${slug}/join`);
    throw err;
  }
  const { group, coveredFrom, allMembers, memberList } = period;
  const holderOverride = wantedHolder && memberList.some((m) => m.id === wantedHolder) ? wantedHolder : null;
  const [allOpenDebts, past] = await Promise.all([
    loadOpenDebts(period.sb, allMembers, group.currency),
    loadPastSettlements(period.sb, group.id),
  ]);
  const view = presentPeriodFor(period, session.member_id, allOpenDebts);
  const { balances, transfers, kasse, open_debts: openDebts } = view;
  const isAdmin = view.is_admin;
  // Büro-Modus: Einfache Mitglieder sehen nur, was sie selbst betrifft.
  const onlyMine = group.office_mode === true && !isAdmin;
  const creditSum = balances.reduce((sum, b) => sum + Math.max(0, b.balance_cents), 0);

  return (
    <main className="min-h-screen max-w-2xl mx-auto px-4 pt-6 pb-24">
      <div className="mb-4">
        <Link
          href={`/g/${slug}`}
          className="text-sm text-roest hover:underline"
        >
          Zurück zur Kasse
        </Link>
        <h1 className="font-display text-3xl font-semibold leading-tight text-espresso mt-2">Abrechnung</h1>
        <p className="text-sm text-roest">
          Stand seit{" "}
          {coveredFrom.toLocaleDateString("de-DE", {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "Europe/Berlin",
          })}
        </p>
        {onlyMine && (
          <p className="mt-2 rounded-xl bg-hafer px-4 py-3 text-sm text-espresso">
            Büro-Modus: Hier steht nur, was dich betrifft. Die Übersicht aller hat die Verwaltung.
          </p>
        )}
      </div>

      {openDebts.length > 0 && (
        <section className="mb-6" aria-labelledby="open-debts-heading">
          <h2 id="open-debts-heading" className="text-sm font-semibold text-roest mb-2">
            Noch offen aus der letzten Abrechnung ({openDebts.length})
          </h2>
          <OpenDebts slug={slug} meId={session.member_id} currency={group.currency} debts={openDebts} />
        </section>
      )}

      <section className="mb-6">
        <h2 className="text-sm font-semibold text-roest mb-2">Stand seit der letzten Abrechnung</h2>
        <div className="grid gap-2">
          {balances.map((b) => {
            const m = { name: b.name };
            const positive = b.balance_cents > 0;
            const zero = b.balance_cents === 0;
            return (
              <div
                key={b.member_id}
                className="flex items-center justify-between bg-papier rounded-xl p-3 "
              >
                <span className="text-espresso font-medium">{m.name}</span>
                <span
                  className={
                    zero
                      ? "text-roest"
                      : positive
                        ? "text-[#35502F] font-semibold"
                        : "text-kirsche font-semibold"
                  }
                >
                  {zero
                    ? "± 0,00 €"
                    : positive
                      ? `+ ${formatEuro(b.balance_cents, group.currency)}`
                      : `− ${formatEuro(-b.balance_cents, group.currency)}`}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {(kasse.cents > 0 || kasse.after_cents > 0) && (
        <section className="mb-6" aria-labelledby="kasse-heading">
          <h2 id="kasse-heading" className="text-sm font-semibold text-roest mb-2">
            Kassenbestand
          </h2>
          <Card>
            <p className="font-display text-2xl font-semibold text-espresso kk-tabular">
              {formatEuro(kasse.cents, group.currency)}
            </p>
            <p className="mt-1 text-sm text-roest">
              {kasse.cents > 0
                ? `Das Geld liegt bei ${kasse.holder_name} und wird mit den nächsten Einkäufen verrechnet.`
                : "Noch ist nichts in der Kasse."}
            </p>
            {kasse.after_cents !== kasse.cents && transfers.length > 0 && (
              <p className="mt-2 text-sm text-roest">
                Nach dem Abschluss:{" "}
                <span className="font-medium text-espresso">{formatEuro(kasse.after_cents, group.currency)}</span>
                {kasse.after_cents > 0 ? `, verwahrt von ${kasse.holder_after_name}.` : "."}
              </p>
            )}
            {isAdmin && memberList.length > 1 && (
              <HolderSelect
                slug={slug}
                members={memberList.map((m) => ({ id: m.id, name: m.name }))}
                value={kasse.holder_after_id ?? kasse.holder_id}
              />
            )}
          </Card>
        </section>
      )}

      <section className="mb-6">
        <h2 className="text-sm font-semibold text-roest mb-2">
          Überweisungen ({transfers.length})
        </h2>
        {transfers.length === 0 ? (
          <Card>
            <p className="text-sm text-roest">
              {onlyMine
                ? "Für dich gibt es gerade nichts zu überweisen."
                : creditSum > 0
                ? `Gerade schuldet niemand etwas. Das Guthaben von ${formatEuro(creditSum, group.currency)} bleibt stehen und wird mit den nächsten Kaffees verrechnet.`
                : "Alles ausgeglichen. Nichts zu überweisen."}
            </p>
          </Card>
        ) : (
          <div className="grid gap-2">
            {transfers.map((t, i) => {
              const iPay = t.from_member_id === session.member_id;
              return (
                <div key={i} className="flex items-center justify-between gap-3 bg-papier rounded-xl p-3">
                  <div className="text-sm">
                    <div className="font-medium text-espresso">
                      {t.from_name} an {t.to_name}
                    </div>
                    <div className="text-roest">{formatEuro(t.amount_cents, group.currency)}</div>
                  </div>
                  {iPay && t.paypal_url ? (
                    <a href={t.paypal_url} target="_blank" rel="noopener noreferrer">
                      <Button size="sm">Per PayPal zahlen</Button>
                    </a>
                  ) : iPay ? (
                    <span className="text-xs text-roest text-right max-w-[140px]">
                      {t.to_name} hat noch keinen PayPal-Namen hinterlegt
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {isAdmin && transfers.length > 0 && (
        <section>
          <h2 className="text-sm font-semibold text-roest mb-2">
            Abrechnung abschließen
          </h2>
          <Card>
            <p className="text-sm text-roest mb-3">
              Schließt den aktuellen Zeitraum ab. Die Überweisungen stehen danach oben als
              offen, bis sie bezahlt und abgehakt sind. Ein Überschuss bleibt in der Kasse.
            </p>
            <FinalizeButton slug={slug} holderId={holderOverride} />
          </Card>
        </section>
      )}

      {past.length > 0 && (
        <section className="mt-8" aria-labelledby="past-heading">
          <h2 id="past-heading" className="text-sm font-semibold text-roest mb-2">
            Frühere Abrechnungen
          </h2>
          <ul className="grid gap-2">
            {past.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 rounded-xl bg-papier p-3 text-sm">
                <span>
                  <span className="block font-medium text-espresso">
                    {new Date(s.finalized_at).toLocaleDateString("de-DE", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                      timeZone: "Europe/Berlin",
                    })}
                  </span>
                  <span className="text-roest">
                    {s.transfers === 1 ? "1 Überweisung" : `${s.transfers} Überweisungen`}, {formatEuro(s.total_cents, group.currency)}
                  </span>
                </span>
                <span className={s.open === 0 ? "text-[#35502F]" : "text-kirsche"}>
                  {s.open === 0 ? "alles bezahlt" : s.open === 1 ? "1 offen" : `${s.open} offen`}
                </span>
              </li>
            ))}
          </ul>
          {isAdmin && (
            <a
              href={`/api/v1/groups/${slug}/export?art=abrechnungen`}
              className="kk-link mt-3 inline-flex min-h-[44px] items-center text-sm"
            >
              Alle Abrechnungen als Tabelle (CSV)
            </a>
          )}
        </section>
      )}
    </main>
  );
}
