import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { after } from "next/server";
import Link from "next/link";
import { readSessionCookie } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import { loadGroupState, type GroupState } from "@/lib/api/groups";
import { getTagStatus } from "@/lib/api/tags";
import { parseTagCode } from "@/lib/tags";
import { PENDING_TAG_COOKIE } from "@/lib/tag-setup";
import { EventButtons } from "@/components/event-buttons";
import { EventFeed } from "@/components/event-feed";
import { MemberBalance } from "@/components/member-balance";
import { CleaningBanner } from "@/components/cleaning-banner";
import { PurchaseForm } from "@/components/purchase-form";
import { LiveGroupView } from "@/components/live-group-view";
import { RecapDownload } from "@/components/recap-download";
import { BountyBoard } from "@/components/bounty-board";
import { LiveBanner } from "@/components/live-banner";
import { TipCards } from "@/components/tip-cards";
import { HeroesList } from "@/components/heroes-list";
import { TapHero } from "@/components/tap-hero";
import { PendingTagBanner } from "@/components/pending-tag-banner";

const headerLink =
  "inline-flex min-h-[44px] items-center rounded-full bg-hafer px-4 text-sm font-semibold text-espresso transition-colors hover:bg-holz-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kupfer";

export default async function GroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ welcome?: string; tap?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const session = await readSessionCookie(slug);
  if (!session) redirect(`/g/${slug}/join${sp.tap === "1" ? "?tap=1" : ""}`);

  const now = new Date();
  let state: GroupState;
  try {
    state = await loadGroupState(session, { now, schedule: (job) => after(job) });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }
  const { snapshot } = state;
  const { group, me, tasks, live, heroes, tips } = snapshot;
  const isAdmin = me.role === "admin";
  const serverNow = now.toISOString();

  // Wurde über /n/<code> ein freies Schild vorgemerkt? Dann hier zum Verbinden anbieten.
  const pendingCode = parseTagCode((await cookies()).get(PENDING_TAG_COOKIE)?.value ?? "");
  const pendingTag =
    pendingCode && (await getTagStatus(pendingCode)).status === "unclaimed" ? pendingCode : null;

  return (
    <LiveGroupView slug={slug} initialEvents={snapshot.events} groupId={state.group_id}>
      <main className="mx-auto min-h-screen max-w-2xl px-4 pb-24 pt-6 text-espresso">
        {sp.welcome === "1" && (
          <section aria-label="Willkommen" className="mb-5 rounded-2xl bg-papier p-4 shadow-sm">
            <h2 className="font-display text-lg">Eure Kasse ist bereit</h2>
            <p className="mt-1 text-sm text-roest">
              Häng den QR-Code an die Maschine, dann kann jede Person mit einem Scan beitreten.
            </p>
            <Link href={`/api/qr/${slug}?format=svg`} target="_blank" className={`${headerLink} mt-3`}>
              QR-Code öffnen
            </Link>
          </section>
        )}

        <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl leading-tight">{group.name}</h1>
            <p className="mt-1 text-sm text-roest">
              Hallo {me.name}. Kürzel der Kasse: <span className="font-mono text-espresso">{slug}</span>
            </p>
          </div>
          <nav aria-label="Kasse" className="flex flex-wrap gap-2">
            <Link href={`/g/${slug}/profile`} className={headerLink}>
              Mein Bereich
            </Link>
            <Link href={`/g/${slug}/vorrat`} className={headerLink}>
              Vorrat und Pflege
            </Link>
            {isAdmin && (
              <Link href={`/g/${slug}/settings`} className={headerLink}>
                Einstellungen
              </Link>
            )}
          </nav>
        </header>

        <div className="grid gap-6">
          {pendingTag && <PendingTagBanner slug={slug} code={pendingTag} isAdmin={isAdmin} />}

          {sp.tap === "1" && (
            <TapHero slug={slug} coffeePriceCents={group.coffee_price_cents} currency={group.currency} />
          )}

          <LiveBanner slug={slug} live={live} meId={me.member_id} serverNow={serverNow} />

          <section aria-label="Eintragen">
            <EventButtons
              slug={slug}
              memberId={me.member_id}
              coffeePriceCents={group.coffee_price_cents}
              currency={group.currency}
              bountyEnabled={group.bounty_enabled}
            />
          </section>

          {group.bounty_enabled ? (
            <BountyBoard
              slug={slug}
              tasks={tasks}
              meId={me.member_id}
              isAdmin={isAdmin}
              coffeePriceCents={group.coffee_price_cents}
              currency={group.currency}
              serverNow={serverNow}
            />
          ) : (
            <CleaningBanner status={snapshot.cleaning} currentMemberId={me.member_id} groupSlug={slug} />
          )}

          {group.bounty_enabled && <HeroesList heroes={heroes} meId={me.member_id} />}

          <TipCards tips={tips} />

          <section aria-labelledby="balance-heading">
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 id="balance-heading" className="font-display text-xl">
                Aktueller Stand
              </h2>
              <Link
                href={`/g/${slug}/settlement`}
                className="inline-flex min-h-[44px] items-center text-sm font-semibold text-nuss underline-offset-4 hover:underline"
              >
                Zur Abrechnung
              </Link>
            </div>
            <MemberBalance members={snapshot.members} balances={snapshot.balances} currency={group.currency} />
            {state.events_truncated && (
              <p className="mt-2 text-xs text-roest">
                Diese Kasse hat sehr viele Buchungen seit der letzten Abrechnung. Der Stand kann unvollständig sein,
                bitte rechnet bald ab.
              </p>
            )}
          </section>

          <section aria-labelledby="purchase-heading">
            <h2 id="purchase-heading" className="mb-2 font-display text-xl">
              Einkauf eintragen
            </h2>
            <PurchaseForm slug={slug} products={snapshot.products} currency={group.currency} />
          </section>

          <section aria-labelledby="feed-heading">
            <h2 id="feed-heading" className="mb-2 font-display text-xl">
              Zuletzt
            </h2>
            <EventFeed
              events={snapshot.events}
              members={snapshot.members}
              products={snapshot.products}
              coffeePriceCents={group.coffee_price_cents}
              currency={group.currency}
              tasks={tasks.map((t) => ({ id: t.id, title: t.title }))}
            />
          </section>

          <section aria-label="Rückblick">
            <RecapDownload slug={slug} />
          </section>
        </div>
      </main>
    </LiveGroupView>
  );
}
