import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { SiteHeader } from "@/components/marketing/site-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import {
  CATEGORY_ORDER,
  CATEGORY_TITLES,
  STATIC_RECOMMENDATIONS,
  hasAmazonLink,
  type PublicRecommendation,
} from "./recommendations";

export const metadata: Metadata = {
  title: "Empfehlungen für die Büro-Maschine",
  description:
    "Worauf es bei Bohnen, Reinigungstabletten, Entkalker und Milchsystemreiniger für den Vollautomaten im Büro ankommt. Kurze, ehrliche Kaufberatung.",
  alternates: { canonical: "/empfehlungen" },
};

const CATEGORY_INTRO: Record<PublicRecommendation["category"], string> = {
  bohnen: "Der größte Posten in jeder Kaffeekasse und der, den man am meisten schmeckt.",
  reinigungstabletten: "Für das Reinigungsprogramm der Brühgruppe.",
  entkalker: "Kalk ist der häufigste Grund, warum Vollautomaten früh ausfallen.",
  milchsystemreiniger: "Nur nötig, wenn eure Maschine Milch aufschäumt.",
};

export default async function EmpfehlungenPage() {
  // TODO(relaunch-core): durch `await getPublicRecommendations()` aus lib/affiliate.ts ersetzen.
  const items: PublicRecommendation[] = STATIC_RECOMMENDATIONS;

  const amazon = hasAmazonLink(items);
  const anySponsored = items.some((i) => i.sponsored && i.url);
  const groups = CATEGORY_ORDER.map((category) => ({
    category,
    entries: items.filter((i) => i.category === category),
  })).filter((g) => g.entries.length > 0);

  return (
    <>
      <SiteHeader current="empfehlungen" />
      <main className="mx-auto w-full max-w-[1180px] px-5 pt-10 sm:px-8 sm:pt-16">
        <div className="max-w-[44rem]">
          <h1 className="kk-h1 !text-[clamp(2.2rem,1.3rem+3.8vw,3.75rem)]">Was wir für die Büro-Maschine empfehlen</h1>
          <p className="kk-lead mt-5 text-roest">
            Eine gepflegte Maschine macht besseren Kaffee und hält Jahre länger. Hier steht, worauf es bei den vier Dingen ankommt, die jede
            Kaffeekasse regelmäßig kauft.
          </p>
          {anySponsored ? (
            <p className="mt-5 rounded-2xl bg-hafer px-4 py-3 text-[0.9375rem] leading-relaxed text-roest">
              Einige Links auf dieser Seite sind Werbelinks und als solche gekennzeichnet. Kaufst du darüber, erhalten wir eine Provision. Für
              dich ändert sich der Preis nicht.
            </p>
          ) : (
            <p className="mt-5 text-[0.9375rem] leading-relaxed text-roest">
              Im Moment steht hier reine Kaufberatung ohne Links zu Händlern. Sobald wir Produkte verlinken, sind Werbelinks deutlich
              gekennzeichnet.
            </p>
          )}
        </div>

        <div className="mt-12 space-y-14 sm:mt-16 sm:space-y-20">
          {groups.map((group, gi) => (
            <section key={group.category} aria-labelledby={`cat-${group.category}`} className="grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,0.6fr)_minmax(0,1fr)]">
              <div className={gi % 2 === 1 ? "lg:pt-3" : undefined}>
                <h2 id={`cat-${group.category}`} lang="de" className="kk-h2 hyphens-auto text-espresso [overflow-wrap:anywhere] lg:!text-[2.25rem]">
                  {CATEGORY_TITLES[group.category]}
                </h2>
                <p className="mt-2 max-w-[22rem] leading-relaxed text-roest">{CATEGORY_INTRO[group.category]}</p>
              </div>
              <ul className="grid gap-5 sm:grid-cols-2">
                {group.entries.map((item) => (
                  <li key={item.id} className={`flex flex-col rounded-3xl bg-papier p-6 shadow-warm ${group.entries.length === 1 ? "sm:col-span-2" : ""}`}>
                    {item.sponsored && item.url && (
                      <Badge tone="kupfer" className="mb-3 self-start">
                        Werbelink
                      </Badge>
                    )}
                    <h3 className="font-display text-xl font-semibold leading-snug text-espresso">{item.title}</h3>
                    <p className="mt-2 max-w-[38rem] leading-relaxed text-roest">{item.body}</p>
                    {item.url && (
                      <a
                        href={item.url}
                        target="_blank"
                        rel={item.sponsored ? "sponsored nofollow noopener" : "noopener"}
                        className={buttonClasses({ variant: "secondary", size: "md", className: "mt-5 self-start" })}
                      >
                        {item.linkLabel ?? "Beim Händler ansehen"}
                        <span className="sr-only">{item.sponsored ? " (Werbelink, öffnet in neuem Tab)" : " (öffnet in neuem Tab)"}</span>
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <section className="mt-16 rounded-5xl bg-hafer px-6 py-10 sm:mt-24 sm:px-12 sm:py-12">
          <h2 className="kk-h3 text-espresso">Wer putzt eigentlich bei euch?</h2>
          <p className="mt-2 max-w-[38rem] leading-relaxed text-roest">
            Das beste Pflegemittel hilft nicht, wenn es niemand benutzt. In der Putzbörse von Kaffeekumpel gibt es für das Reinigen Freitassen.
          </p>
          <Link href="/#putzboerse" className={buttonClasses({ variant: "primary", size: "lg", className: "mt-6" })}>
            Putzbörse ansehen
          </Link>
        </section>

        {amazon && <p className="mt-10 text-[0.9375rem] leading-relaxed text-roest">Als Amazon-Partner verdiene ich an qualifizierten Verkäufen.</p>}
        <p className="mt-6 max-w-[44rem] text-sm leading-relaxed text-roest">
          Die Hinweise ersetzen nicht die Anleitung des Herstellers. Was eure Maschine verträgt, steht dort.
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
