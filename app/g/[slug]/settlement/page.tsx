import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { supabaseService } from "@/lib/supabase/server";
import { readSessionCookie } from "@/lib/auth/session";
import { computeSettlement } from "@/lib/settlement/calculate";
import { preparePaymentsForViewer } from "@/lib/settlement/open-payments";
import { loadEventsAfter } from "@/lib/api/events-load";
import { formatEuro } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { buttonClasses } from "@/components/ui/button";
import { SettlementBalances } from "@/components/settlement-balances";
import { FinalizeButton } from "./finalize-button";

export default async function SettlementPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const session = await readSessionCookie(slug);
  if (!session) redirect(`/g/${slug}/join`);

  const sb = supabaseService();

  const { data: group } = await sb
    .from("groups")
    .select("*")
    .eq("slug", slug)
    .single();
  if (!group) notFound();

  // Aktueller Abrechnungs-Zeitraum: seit letztem Settlement bis jetzt
  const { data: lastSettlement } = await sb
    .from("settlements")
    .select("finalized_at, covered_to")
    .eq("group_id", group.id)
    .order("finalized_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const coveredFrom = lastSettlement
    ? new Date(lastSettlement.covered_to)
    : new Date(group.created_at);

  const [{ data: members }, loaded] = await Promise.all([
    sb.from("members").select("*").eq("group_id", group.id).eq("active", true),
    loadEventsAfter(sb, group.id, coveredFrom.toISOString()),
  ]);

  const memberList = members ?? [];
  const eventList = loaded.events;

  const { balances, transfers } = computeSettlement(
    eventList.map((e) => ({
      member_id: e.member_id,
      type: e.type,
      cost_cents: e.cost_cents,
      reward_cents: e.reward_cents,
    })),
    group.coffee_price_cents,
    memberList.map((m) => m.id),
  );

  const memberById = new Map(memberList.map((m) => [m.id, m]));
  const isAdmin =
    memberList.find((m) => m.id === session.member_id)?.role === "admin";

  // PayPal-Links entstehen hier auf dem Server, und nur für Überweisungen,
  // die der Betrachter selbst zahlt. An den Browser gehen keine PayPal-Namen.
  const payments = preparePaymentsForViewer(
    transfers,
    session.member_id,
    new Map(memberList.map((m) => [m.id, m.paypal_handle ?? null])),
    group.currency,
  );
  const balanceRows = balances.flatMap((b) => {
    const m = memberById.get(b.member_id);
    return m ? [{ member_id: b.member_id, name: m.name, balance_cents: b.balance_cents }] : [];
  });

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
          })}
        </p>
      </div>

      <section className="mb-6">
        <h2 className="text-sm font-semibold text-roest mb-1">Stand</h2>
        <p className="text-sm text-roest mb-2">
          Tippe auf einen Namen, um zu sehen, wer wem zahlt.
        </p>
        <SettlementBalances
          rows={balanceRows}
          payments={payments}
          viewerId={session.member_id}
          currency={group.currency}
        />
      </section>

      <section className="mb-6">
        <h2 className="text-sm font-semibold text-roest mb-2">
          Überweisungen ({payments.length})
        </h2>
        {payments.length === 0 ? (
          <Card>
            <p className="text-sm text-roest">
              Alles ausgeglichen. Nichts zu überweisen.
            </p>
          </Card>
        ) : (
          <div className="grid gap-2">
            {payments.map((t, i) => {
              const from = memberById.get(t.from_member_id);
              const to = memberById.get(t.to_member_id);
              if (!from || !to) return null;
              return (
                <div
                  key={i}
                  className="flex items-center justify-between bg-papier rounded-xl p-3 "
                >
                  <div className="text-sm">
                    <div className="font-medium text-espresso">
                      {from.name} an {to.name}
                    </div>
                    <div className="text-roest">
                      {formatEuro(t.amount_cents, group.currency)}
                    </div>
                  </div>
                  {t.paypal_url ? (
                    <a
                      href={t.paypal_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonClasses({ size: "sm" })}
                    >
                      Per PayPal zahlen
                    </a>
                  ) : t.recipient_without_paypal ? (
                    <span className="text-xs text-roest text-right max-w-[140px]">
                      {to.name} hat noch keinen PayPal-Namen hinterlegt
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {isAdmin && payments.length > 0 && (
        <section>
          <h2 className="text-sm font-semibold text-roest mb-2">
            Abrechnung abschließen
          </h2>
          <Card>
            <p className="text-sm text-roest mb-3">
              Schließt den aktuellen Zeitraum ab. Danach beginnt ein neuer
              Abrechnungslauf mit Saldo 0.
            </p>
            <FinalizeButton slug={slug} />
          </Card>
        </section>
      )}
    </main>
  );
}
