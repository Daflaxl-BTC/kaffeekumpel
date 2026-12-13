import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { SiteHeader } from "@/components/marketing/site-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import { AMAZON_DISCLOSURE, SPONSORED_LABEL, amazonDisclosureRequired, getPublicRecommendations } from "@/lib/affiliate";
import { ADVICE, CATEGORY_INTRO, CATEGORY_ORDER, CATEGORY_TITLES } from "./recommendations";

export const metadata: Metadata = {
  title: "Empfehlungen für die Büro-Maschine",
  description:
    "Worauf es bei Bohnen, Reinigungstabletten, Entkalker und Milchsystemreiniger für den Vollautomaten im Büro ankommt. Kurze, ehrliche Kaufberatung.",
  alternates: { canonical: "/empfehlungen" },
};

export default function EmpfehlungenPage() {
  const recs = getPublicRecommendations();
  const amazon = amazonDisclosureRequired(recs);
  const anySponsored = recs.some((r) => r.sponsored);
  const groups = CATEGORY_ORDER.map((category) => ({
    category,
    advice: ADVICE.filter((a) => a.category === category),
    links: recs.filter((r) => r.category === category),
  })).filter((g) => g.advice.length > 0 || g.links.length > 0);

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
          <p className="mt-5 rounded-2xl bg-hafer px-4 py-3 text-[0.9375rem] leading-relaxed text-roest">
            {anySponsored
              ? `Links mit dem Hinweis „${SPONSORED_LABEL}“ sind Werbung: Kaufst du darüber ein, erhalten wir eine Provision. Für dich ändert sich der Preis nicht.`
              : "Die Links führen zu Händlern, bei denen es die Sachen gibt. Wir verdienen daran derzeit nichts. Sollte sich das ändern, steht am Link deutlich „Werbelink“."}
          </p>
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
              <div>
                {group.advice.length > 0 && (
                  <ul className="grid gap-5 sm:grid-cols-2">
                    {group.advice.map((item) => (
                      <li key={item.id} className={`rounded-3xl bg-papier p-6 shadow-warm ${group.advice.length === 1 ? "sm:col-span-2" : ""}`}>
                        <h3 className="font-display text-xl font-semibold leading-snug text-espresso">{item.title}</h3>
                        <p className="mt-2 max-w-[38rem] leading-relaxed text-roest">{item.body}</p>
                      </li>
                    ))}
                  </ul>
                )}
                {group.links.length > 0 && (
                  <div className="mt-5 rounded-3xl bg-hafer p-3 sm:p-4">
                    <h3 className="px-3 pt-2 text-[0.9375rem] font-semibold text-espresso">Hier gibt es das</h3>
                    <ul className="mt-2 grid gap-2">
                      {group.links.map((rec) => (
                        <li key={rec.id}>
                          <a
                            href={rec.href}
                            target="_blank"
                            rel={rec.rel}
                            className="group flex min-h-[64px] items-center justify-between gap-4 rounded-2xl bg-papier px-4 py-3 shadow-warm-sm transition-shadow hover:shadow-warm"
                          >
                            <span className="min-w-0">
                              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="font-semibold text-espresso">{rec.title}</span>
                                {rec.sponsored && <Badge tone="kupfer">{SPONSORED_LABEL}</Badge>}
                              </span>
                              <span className="mt-0.5 block text-sm leading-snug text-roest">{rec.description}</span>
                            </span>
                            <span className="shrink-0 text-sm font-semibold text-nuss underline decoration-holz-400 decoration-2 underline-offset-4 group-hover:text-espresso">
                              bei {rec.partner_label}
                              <span className="sr-only">{rec.sponsored ? ` ansehen (${SPONSORED_LABEL}, öffnet in neuem Tab)` : " ansehen (öffnet in neuem Tab)"}</span>
                            </span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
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

        {amazon && <p className="mt-10 text-[0.9375rem] leading-relaxed text-roest">{AMAZON_DISCLOSURE}</p>}
        <p className="mt-6 max-w-[44rem] text-sm leading-relaxed text-roest">
          Die Hinweise ersetzen nicht die Anleitung des Herstellers. Was eure Maschine verträgt, steht dort.
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
