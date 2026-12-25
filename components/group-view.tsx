import Link from "next/link";
import type { GroupSnapshot } from "@/lib/api/types";
import { formatEuro } from "@/lib/utils";
import { Logo } from "@/components/brand/logo";
import { EventButtons } from "@/components/event-buttons";
import { EventFeed } from "@/components/event-feed";
import { MemberBalance } from "@/components/member-balance";
import { CleaningBanner } from "@/components/cleaning-banner";
import { PurchaseForm } from "@/components/purchase-form";
import { RecapDownload } from "@/components/recap-download";
import { BountyBoard } from "@/components/bounty-board";
import { LiveBanner } from "@/components/live-banner";
import { TipCards } from "@/components/tip-cards";
import { HeroesList } from "@/components/heroes-list";
import { TapHero } from "@/components/tap-hero";
import { PendingTagBanner } from "@/components/pending-tag-banner";

/**
 * Kassenansicht, reine Darstellung. Die Daten lädt app/g/[slug]/page.tsx;
 * app/dev/kasse rendert dieselbe Ansicht mit Beispieldaten zur Sichtprüfung.
 *
 * Reihenfolge auf dem Handy: Kaffee-Knopf mit eigenem Stand, Kaffeerunde,
 * Putzbörse, Kaffeehelden, Tipps, Verlauf, Stand aller, Einkauf, Rückblick.
 * Ab lg steht der Kaffee-Knopf links fest, alles Weitere läuft rechts.
 */

export interface GroupViewProps {
  slug: string;
  snapshot: GroupSnapshot;
  /** Serverzeit des Renderings (ISO), Startwert für Countdowns. */
  serverNow: string;
  eventsTruncated?: boolean;
  /** Gerade angelegt (?welcome=1). */
  welcome?: boolean;
  /** Über das Schild gekommen (?tap=1). */
  tap?: boolean;
  /** Vorgemerkter freier Schild-Code, falls vorhanden. */
  pendingTag?: string | null;
}

const navLink =
  "inline-flex min-h-[44px] items-center rounded-xl bg-hafer px-4 text-sm font-semibold text-espresso shadow-[inset_0_0_0_1px_rgba(166,124,82,0.24)] transition-colors hover:bg-holz-200";

export function GroupView({
  slug,
  snapshot,
  serverNow,
  eventsTruncated = false,
  welcome = false,
  tap = false,
  pendingTag = null,
}: GroupViewProps) {
  const { group, me, tasks, live, heroes, tips } = snapshot;
  const isAdmin = me.role === "admin";
  // Büro-Modus: Der Server schickt einfachen Mitgliedern nur den eigenen Stand.
  const onlyMine = group.office_mode && !isAdmin;
  const myBalance = snapshot.balances.find((b) => b.member_id === me.member_id)?.balance_cents ?? 0;
  const balanceLabel = myBalance > 0 ? "Dein Guthaben" : myBalance < 0 ? "Bei dir offen" : "Dein Stand";
  const balanceValue = myBalance === 0 ? "Ausgeglichen" : formatEuro(Math.abs(myBalance), group.currency);

  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl px-4 pb-28 pt-5 text-espresso sm:px-6 lg:max-w-[1080px] lg:pt-8">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/" aria-label="Kaffeekumpel, zur Startseite" className="shrink-0 rounded-xl">
            <Logo variant="mark" height={44} decorative />
          </Link>
          <div className="min-w-0">
            <h1 className="font-display text-[1.75rem] font-semibold leading-tight [overflow-wrap:anywhere] sm:text-3xl">{group.name}</h1>
            <p className="mt-0.5 text-sm text-roest">
              Hallo {me.name}. Kürzel der Kasse: <span className="font-semibold tracking-wider text-espresso kk-tabular">{slug}</span>
            </p>
          </div>
        </div>
        <nav aria-label="Kasse" className="flex flex-wrap gap-2">
          <Link href={`/g/${slug}/profile`} className={navLink}>
            Mein Bereich
          </Link>
          <Link href={`/g/${slug}/vorrat`} className={navLink}>
            Vorrat und Pflege
          </Link>
          {isAdmin && (
            <Link href={`/g/${slug}/settings`} className={navLink}>
              Einstellungen
            </Link>
          )}
        </nav>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:items-start lg:gap-8">
        {/* Links (auf dem Handy zuerst): Kaffee-Knopf und eigener Stand */}
        <div className="grid gap-6 lg:sticky lg:top-6">
          {tap && <TapHero slug={slug} coffeePriceCents={group.coffee_price_cents} currency={group.currency} />}

          <section aria-label="Eintragen" className="rounded-4xl bg-papier p-5 shadow-warm sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-x-4">
              <p>
                <span className="block text-sm text-roest">{balanceLabel}</span>
                <span
                  className={`mt-0.5 block font-display text-3xl font-semibold leading-none kk-tabular ${
                    myBalance < 0 ? "text-kirsche" : myBalance > 0 ? "text-[#35502F]" : "text-espresso"
                  }`}
                >
                  {balanceValue}
                </span>
              </p>
              <Link href={`/g/${slug}/settlement`} className="kk-link inline-flex min-h-[44px] items-center text-sm">
                Zur Abrechnung
              </Link>
            </div>
            {snapshot.kasse_cents > 0 && (
              <p className="mt-2 text-sm text-roest">In der Kasse: {formatEuro(snapshot.kasse_cents, group.currency)}</p>
            )}
            {snapshot.my_open_debt_cents > 0 && (
              <Link
                href={`/g/${slug}/settlement`}
                className="mt-3 flex min-h-[44px] items-center justify-between gap-3 rounded-xl bg-[#F4D9D2] px-4 py-2 text-sm font-medium text-[#7E2F1E]"
              >
                <span>Aus der letzten Abrechnung sind noch {formatEuro(snapshot.my_open_debt_cents, group.currency)} offen.</span>
                <span className="shrink-0 underline underline-offset-4">Jetzt zahlen</span>
              </Link>
            )}
            <EventButtons
              slug={slug}
              memberId={me.member_id}
              coffeePriceCents={group.coffee_price_cents}
              currency={group.currency}
              bountyEnabled={group.bounty_enabled}
              showCoffee={!tap}
            />
          </section>
        </div>

        {/* Rechts: alles Weitere in der Reihenfolge, in der man es braucht */}
        <div className="grid min-w-0 gap-8">
          {welcome && (
            <section aria-label="Willkommen" className="rounded-3xl bg-holz-200 p-5">
              <h2 className="font-display text-xl font-semibold">Eure Kasse ist bereit</h2>
              <p className="mt-1 text-[0.9375rem] leading-relaxed text-espresso">
                Häng den QR-Code an die Maschine, dann kann jede Person mit einem Scan beitreten.
              </p>
              <Link
                href={`/api/qr/${slug}?format=svg`}
                target="_blank"
                className="mt-3 inline-flex min-h-[44px] items-center rounded-xl bg-nuss px-5 text-base font-semibold text-papier transition-colors hover:bg-roest"
              >
                QR-Code öffnen
              </Link>
            </section>
          )}

          {isAdmin && !group.open_join && !me.email && (
            <section aria-label="Zugang sichern" className="rounded-3xl bg-hafer p-5">
              <h2 className="font-display text-xl font-semibold">Sichere deinen Zugang</h2>
              <p className="mt-1 text-[0.9375rem] leading-relaxed text-espresso">
                Du verwaltest diese Kasse, hast aber keine E-Mail hinterlegt. Mit einem neuen Handy kämst du sonst nicht
                mehr hinein.
              </p>
              <Link
                href={`/g/${slug}/profile`}
                className="mt-3 inline-flex min-h-[44px] items-center rounded-xl bg-nuss px-5 text-base font-semibold text-papier transition-colors hover:bg-roest"
              >
                E-Mail hinterlegen
              </Link>
            </section>
          )}

          {pendingTag && <PendingTagBanner slug={slug} code={pendingTag} isAdmin={isAdmin} />}

          <LiveBanner slug={slug} live={live} meId={me.member_id} serverNow={serverNow} officeMode={group.office_mode} />

          {group.bounty_enabled ? (
            <BountyBoard
              slug={slug}
              tasks={tasks}
              meId={me.member_id}
              isAdmin={isAdmin}
              coffeePriceCents={group.coffee_price_cents}
              currency={group.currency}
              serverNow={serverNow}
              officeMode={group.office_mode}
            />
          ) : (
            <CleaningBanner status={snapshot.cleaning} currentMemberId={me.member_id} groupSlug={slug} />
          )}

          {group.bounty_enabled && <HeroesList heroes={heroes} meId={me.member_id} />}

          <TipCards tips={tips} />

          <section aria-labelledby="feed-heading">
            <h2 id="feed-heading" className="kk-h3 mb-3">
              Zuletzt
            </h2>
            <EventFeed
              events={snapshot.events}
              members={[...snapshot.members, ...snapshot.former_members]}
              products={snapshot.products}
              coffeePriceCents={group.coffee_price_cents}
              currency={group.currency}
              tasks={tasks.map((t) => ({ id: t.id, title: t.title }))}
              storno={{ slug, meId: me.member_id, isAdmin, coveredFrom: snapshot.covered_from }}
              dayOnlyExcept={group.office_mode ? me.member_id : null}
            />
            {group.office_mode && (
              <p className="mt-2 text-sm text-roest">
                Büro-Modus: Wann und wie viel andere trinken, steht hier nicht. Deine eigenen Kaffees siehst nur du.
              </p>
            )}
          </section>

          <section aria-labelledby="balance-heading">
            <h2 id="balance-heading" className="kk-h3 mb-3">
              {onlyMine ? "Dein Stand" : "Stand aller"}
            </h2>
            <MemberBalance
              members={onlyMine ? snapshot.members.filter((m) => m.id === me.member_id) : snapshot.members}
              balances={snapshot.balances}
              currency={group.currency}
            />
            {onlyMine && (
              <p className="mt-2 text-sm text-roest">Die Stände der anderen sieht im Büro-Modus nur die Verwaltung.</p>
            )}
            {eventsTruncated && (
              <p className="mt-2 text-sm text-roest">
                Diese Kasse hat sehr viele Buchungen seit der letzten Abrechnung. Der Stand kann unvollständig sein, bitte rechnet bald ab.
              </p>
            )}
          </section>

          <section aria-labelledby="purchase-heading">
            <h2 id="purchase-heading" className="kk-h3 mb-3">
              Einkauf eintragen
            </h2>
            <PurchaseForm slug={slug} products={snapshot.products} currency={group.currency} />
          </section>

          <section aria-label="Rückblick">
            <RecapDownload slug={slug} groupCreatedAt={group.created_at} officeMode={group.office_mode} />
          </section>
        </div>
      </div>
    </main>
  );
}
