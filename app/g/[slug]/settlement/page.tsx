import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { supabaseService } from "@/lib/supabase/server";
import { readSessionCookie } from "@/lib/auth/session";
import { computeSettlement } from "@/lib/settlement/calculate";
import { buildPaypalMeLink } from "@/lib/settlement/paypal";
import { loadEventsAfter } from "@/lib/api/events-load";
import { loadOpenDebts } from "@/lib/api/settlement";
import { formatEuro } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FinalizeButton } from "./finalize-button";
import { OpenDebts } from "./open-debts";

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
    sb.from("members").select("*").eq("group_id", group.id),
    loadEventsAfter(sb, group.id, coveredFrom.toISOString()),
  ]);

  // Ehemalige Mitglieder erscheinen nur noch, wenn bei ihnen ein Betrag offen ist.
  const allMembers = members ?? [];
  const memberList = allMembers.filter((m) => m.active);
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

  const memberById = new Map(allMembers.map((m) => [m.id, m]));
  const openDebts = await loadOpenDebts(sb, allMembers, group.currency);
  const isAdmin =
    memberList.find((m) => m.id === session.member_id)?.role === "admin";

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
            const m = memberById.get(b.member_id);
            if (!m || (!m.active && b.balance_cents === 0)) return null;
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

      <section className="mb-6">
        <h2 className="text-sm font-semibold text-roest mb-2">
          Überweisungen ({transfers.length})
        </h2>
        {transfers.length === 0 ? (
          <Card>
            <p className="text-sm text-roest">
              Alles ausgeglichen. Nichts zu überweisen.
            </p>
          </Card>
        ) : (
          <div className="grid gap-2">
            {transfers.map((t, i) => {
              const from = memberById.get(t.from_member_id);
              const to = memberById.get(t.to_member_id);
              if (!from || !to) return null;
              const amILocus = from.id === session.member_id;
              const paypalReady = amILocus && to.paypal_handle;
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
                  {paypalReady ? (
                    <a
                      href={buildPaypalMeLink({
                        handle: to.paypal_handle!,
                        amount_cents: t.amount_cents,
                        currency: group.currency,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Button size="sm">Per PayPal zahlen</Button>
                    </a>
                  ) : amILocus && !to.paypal_handle ? (
                    <span className="text-xs text-roest text-right max-w-[140px]">
                      {to.name} hat noch keinen PayPal-Handle hinterlegt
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
              offen, bis sie bezahlt und abgehakt sind. Der neue Zeitraum beginnt bei null.
            </p>
            <FinalizeButton slug={slug} />
          </Card>
        </section>
      )}
    </main>
  );
}
