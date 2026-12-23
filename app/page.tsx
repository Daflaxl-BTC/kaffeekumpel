import type { Metadata } from "next";
import Link from "next/link";
import { hostingProvider } from "@/lib/hosting";
import { APP_STORE_URL, siteUrl } from "@/lib/site";
import { buttonClasses } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SectionHeading } from "@/components/ui/section-heading";
import { WoodStand } from "@/components/brand/wood-stand";
import { SiteHeader } from "@/components/marketing/site-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import { HeroScene } from "@/components/marketing/hero-scene";
import { BountyDemo } from "@/components/marketing/bounty-demo";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const WRAP = "mx-auto w-full max-w-[1180px] px-5 sm:px-8";

/* Beispielrechnung "Faire Kosten": alles ganzzahlig, in Zehntelcent. */
const EXAMPLE = {
  machineCents: 60000,
  lifetimeCups: 10000,
  beansCentsPerKg: 1800,
  gramsPerCup: 9,
  extrasTenthCents: 30,
};
const machineTenth = Math.round((EXAMPLE.machineCents * 10) / EXAMPLE.lifetimeCups);
const beansTenth = Math.round((EXAMPLE.beansCentsPerKg * EXAMPLE.gramsPerCup * 10) / 1000);
const sumTenth = machineTenth + beansTenth + EXAMPLE.extrasTenthCents;
const suggestionCents = Math.ceil(sumTenth / 50) * 5;

function tenthCents(value: number): string {
  return `${Math.floor(value / 10)},${value % 10} Cent`;
}

function jsonLd(): string {
  const base = siteUrl();
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Kaffeekumpel",
    url: base,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web, iOS",
    sameAs: [APP_STORE_URL],
    inLanguage: "de",
    description:
      "Digitale Kaffeekasse für Büros und WGs: ein Tipp je Kaffee, faire Abrechnung per PayPal-Link, Putzbörse für die Maschine. Ohne Konto.",
    offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
    publisher: { "@type": "Organization", name: "Felix Ventures" },
  }).replace(/</g, "\\u003c");
}

export default function LandingPage() {
  const hetzner = hostingProvider() === "hetzner";

  const steps = [
    {
      title: "Antippen oder scannen",
      body: "Halte dein Handy an den Aufsteller oder scanne den QR-Code an der Maschine. Beim ersten Mal trägst du deinen Namen ein. Das war die ganze Anmeldung.",
    },
    {
      title: "Ein Tipp je Kaffee",
      body: "Die Kasse zählt mit. Alle sehen jederzeit ihren Stand, und niemand muss eine Liste führen oder Münzen zählen.",
    },
    {
      title: "Am Monatsende ein Tipp zu PayPal",
      body: "Kaffeekumpel rechnet aus, wer wem wie viel schuldet, und öffnet PayPal mit dem passenden Betrag.",
    },
  ];

  const trust = [
    {
      title: "Kein Konto nötig",
      body: "Dein Name genügt, ein Spitzname auch. Auf einem neuen Gerät kommst du mit dem QR-Code oder dem sechsstelligen Kürzel deiner Kasse wieder hinein.",
    },
    {
      title: "Keine Tracking-Cookies",
      body: "Keine Werbenetzwerke, keine Profile. Wir setzen nur technisch notwendige Cookies, damit dein Gerät weiß, zu welcher Kasse du gehörst.",
    },
    {
      title: "Kostenlos nutzbar",
      body: "Die Kasse kostet nichts. Wenn wir etwas verdienen, dann über Empfehlungen, die deutlich als Werbelink gekennzeichnet sind.",
    },
    {
      title: "Wir fassen kein Geld an",
      body: "Bezahlt wird direkt von Person zu Person über PayPal. Kaffeekumpel erzeugt nur den Link, in dem der Betrag schon steht.",
    },
    hetzner
      ? {
          title: "Server in Deutschland",
          body: "Website und Datenbank laufen auf einem eigenen Server in einem Rechenzentrum in Deutschland.",
        }
      : {
          title: "Daten in Frankfurt am Main",
          body: "Datenbank und Serverfunktionen laufen in Rechenzentren in Frankfurt am Main. Die Anbieter dahinter haben ihren Sitz in den USA; die Einzelheiten stehen in der Datenschutzerklärung.",
        },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd() }} />
      <SiteHeader current="start" />

      <main className="overflow-x-clip">
        {/* Hero */}
        <section className={`${WRAP} grid items-center gap-x-10 gap-y-10 pb-8 pt-10 sm:pt-14 lg:grid-cols-[minmax(0,1.22fr)_minmax(0,1fr)] lg:pt-16`}>
          <div className="max-w-[42rem]">
            <h1 className="kk-h1">
              <span className="block">Die Kaffeekasse, die sich selbst führt.</span>
              <span className="block">Und die Maschine gleich mit.</span>
            </h1>
            <p className="kk-lead mt-6 max-w-[33rem] text-roest">
              Ein Tipp je Kaffee, am Monatsende ein Tipp zu PayPal. Und wer die Maschine putzt, trinkt dafür gratis. Für Büros und WGs,
              die ihre Strichliste leid sind.
            </p>
            <div className="mt-8 flex flex-col gap-x-6 gap-y-3 sm:flex-row sm:items-center">
              <Link href="/new" className={buttonClasses({ variant: "accent", size: "xl" })}>
                Kaffeekasse anlegen
              </Link>
              <Link href="/login" className="kk-link inline-flex min-h-[44px] items-center self-start sm:self-auto">
                Ich habe schon eine Kasse
              </Link>
            </div>
            <p className="mt-5 text-[0.9375rem] leading-relaxed text-roest">
              Kostenlos und ohne Konto. Drei Angaben, dann steht deine Kasse.
            </p>
          </div>
          <HeroScene />
        </section>

        {/* So funktioniert's */}
        <section id="so-gehts" className={`${WRAP} scroll-mt-6 pt-16 sm:pt-24`}>
          <div className="rounded-5xl bg-hafer px-6 py-12 sm:px-12 sm:py-16">
            <SectionHeading title="So funktioniert's" lead="Drei Handgriffe. Mehr ist es wirklich nicht." />
            <ol className="mt-10 grid gap-y-10 md:mt-14 md:grid-cols-3 md:gap-x-10">
              {steps.map((step, i) => (
                <li key={step.title} className={i === 1 ? "md:pt-14" : i === 2 ? "md:pt-28" : undefined}>
                  <span className="block font-display text-[5.5rem] font-semibold leading-[0.8] text-holz-400" aria-hidden="true">
                    {i + 1}
                  </span>
                  <h3 className="kk-h3 mt-5 text-espresso">
                    <span className="sr-only">Schritt {i + 1}: </span>
                    {step.title}
                  </h3>
                  <p className="mt-2.5 max-w-[22rem] leading-relaxed text-roest">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Putzbörse */}
        <section id="putzboerse" className="scroll-mt-6 pt-16 sm:pt-24">
          <div className="kk-espresso kk-on-dark">
            <div className={`${WRAP} grid items-center gap-x-14 gap-y-10 py-16 sm:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]`}>
              <div>
                <SectionHeading
                  onDark
                  title={
                    <>
                      <span className="block">Die Putzbörse:</span>
                      <span className="block">Wer putzt, trinkt gratis.</span>
                    </>
                  }
                  lead="Jede Maschine hat diese eine Aufgabe, die alle sehen und niemand erledigt. Bei Kaffeekumpel hängt daran ein Dankeschön in Freitassen. Bleibt die Aufgabe liegen, steigt es von 2 auf 4 auf 6, bis jemand sagt: Das ist es mir wert."
                />
                <div className="mt-8 max-w-[34rem] rounded-3xl bg-[#3B2616] p-5 sm:p-6">
                  <h3 className="font-display text-xl font-semibold text-papier">Abwarten lohnt sich nicht</h3>
                  <p className="mt-2 leading-relaxed text-holz-200">
                    Ist das höchste Dankeschön erreicht und noch ein Tag vergangen, beginnt die Pflichtrunde: Es gibt wieder nur 2 Freitassen,
                    und die Aufgabe geht an die Person, die zuletzt am wenigsten geputzt hat.
                  </p>
                </div>
              </div>
              <BountyDemo />
            </div>
          </div>
        </section>

        {/* Kaffeerunde */}
        <section className={`${WRAP} grid items-center gap-x-14 gap-y-10 pt-16 sm:pt-24 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1fr)]`}>
          <figure className="order-2 lg:order-1">
            <div className="relative mx-auto max-w-[30rem] space-y-4">
              <div className="flex items-center gap-4 rounded-3xl bg-papier p-5 shadow-warm">
                <div className="flex shrink-0 -space-x-3" aria-hidden="true">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-holz-400 font-display text-lg font-semibold text-espresso ring-4 ring-papier">A</span>
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-nuss font-display text-lg font-semibold text-papier ring-4 ring-papier">T</span>
                </div>
                <div>
                  <p className="flex items-center gap-2 text-sm font-semibold text-[#35502F]">
                    <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                      <span className="kk-breathe absolute inset-0 rounded-full bg-salbei" />
                      <span className="relative h-2.5 w-2.5 rounded-full bg-salbei" />
                    </span>
                    Gerade an der Maschine
                  </p>
                  <p className="mt-1 leading-snug text-espresso">Anna und Tom holen sich einen Kaffee. Kommst du dazu?</p>
                </div>
              </div>
              <div className="ml-8 flex items-center gap-4 rounded-3xl bg-holz-200 p-5 sm:ml-16">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-espresso font-display text-lg font-semibold text-crema" aria-hidden="true">
                  M
                </span>
                <div>
                  <p className="text-sm font-semibold text-roest">Kaffeerunde</p>
                  <p className="mt-1 leading-snug text-espresso">Mira ruft zur Runde. Wer mag, kommt jetzt in die Küche.</p>
                </div>
              </div>
            </div>
            <figcaption className="mx-auto mt-4 max-w-[30rem] text-sm text-roest">So erscheinen die Hinweise in eurer Kasse. Die Namen sind Beispiele.</figcaption>
          </figure>
          <SectionHeading
            className="order-1 lg:order-2"
            title="Kaffee schmeckt besser zu zweit."
            lead="Kaffeekumpel zeigt dir, wenn Kolleginnen und Kollegen gerade an der Maschine stehen. Stell dich dazu oder ruf selbst eine Runde aus. Gerade wer im Einzelbüro sitzt, bekommt so wieder mit, wann die anderen Pause machen."
          />
        </section>

        {/* Faire Kosten */}
        <section className={`${WRAP} grid items-center gap-x-14 gap-y-10 pt-16 sm:pt-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]`}>
          <div>
            <SectionHeading
              title="Was kostet eine Tasse wirklich?"
              lead="Trag ein, was Maschine und Bohnen gekostet haben. Kaffeekumpel rechnet daraus den Preis je Tasse aus, der die Kasse trägt. Niemand zahlt drauf, niemand verdient daran."
            />
            <p className="mt-6 max-w-[36rem] leading-relaxed text-roest">
              Am Monatsende bekommt jede Person einen PayPal-Link, in dem der Betrag schon steht. Ein Tipp, und die Sache ist erledigt.
            </p>
            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[0.9375rem] text-roest">
              So sieht der Link aus
              <span className="whitespace-nowrap rounded-xl bg-hafer px-3 py-2 font-medium text-espresso kk-tabular">paypal.me/anna/5,20EUR</span>
            </p>
          </div>
          <div className="mx-auto w-full max-w-[25rem] rotate-[-1.5deg] drop-shadow-[0_18px_22px_rgba(91,58,30,0.22)]">
            <div className="kk-receipt bg-papier px-7 pb-10 pt-7 sm:px-8">
              <p className="font-display text-xl font-semibold text-espresso">Beispielrechnung</p>
              <p className="mt-1 text-sm text-roest">Eine Tasse aus dem Büro-Vollautomaten</p>
              <dl className="mt-6 space-y-4 kk-tabular">
                <div className="flex items-baseline justify-between gap-4">
                  <dt>
                    <span className="block font-medium text-espresso">Maschine</span>
                    <span className="block text-sm text-roest">600 € auf 10.000 Tassen</span>
                  </dt>
                  <dd className="shrink-0 font-medium text-espresso">{tenthCents(machineTenth)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt>
                    <span className="block font-medium text-espresso">Bohnen</span>
                    <span className="block text-sm text-roest">18 € je Kilo, 9 Gramm je Tasse</span>
                  </dt>
                  <dd className="shrink-0 font-medium text-espresso">{tenthCents(beansTenth)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt>
                    <span className="block font-medium text-espresso">Milch und Pflege</span>
                    <span className="block text-sm text-roest">Reiniger, Entkalker, Filter</span>
                  </dt>
                  <dd className="shrink-0 font-medium text-espresso">{tenthCents(EXAMPLE.extrasTenthCents)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 pt-2">
                  <dt className="text-roest">Zusammen</dt>
                  <dd className="shrink-0 text-roest">{tenthCents(sumTenth)}</dd>
                </div>
              </dl>
              <div className="mt-5 flex items-end justify-between gap-4 rounded-2xl bg-hafer px-4 py-4">
                <p className="text-sm leading-snug text-roest">
                  Vorschlag,
                  <br />
                  auf 5 Cent aufgerundet
                </p>
                <p className="font-display text-4xl font-semibold leading-none text-espresso kk-tabular">
                  {suggestionCents} <span className="font-sans text-base font-medium text-roest">Cent</span>
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Der Aufsteller */}
        <section className={`${WRAP} pt-16 sm:pt-28`}>
          <div className="kk-wood relative grid items-center gap-x-10 gap-y-6 overflow-hidden rounded-5xl px-6 py-12 sm:px-12 sm:py-14 md:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)]">
            <div>
              <Badge tone="dunkel" dot>
                Erste Muster sind in Arbeit
              </Badge>
              <h2 className="kk-h2 mt-5 text-espresso">Der Aufsteller: Handy dranhalten, fertig.</h2>
              <p className="kk-lead mt-4 max-w-[34rem] text-espresso">
                Ein kleiner Aufsteller aus massivem Nussbaum mit NFC-Chip, der neben der Maschine steht. Wer sein Handy dranhält, landet direkt in eurer
                Kasse. Kein Suchen, kein Abtippen.
              </p>
              <p className="mt-4 max-w-[34rem] leading-relaxed text-espresso">
                Bis es so weit ist, bekommt jede Kasse einen QR-Code zum Ausdrucken.
              </p>
              <Link href="/aufsteller" className={buttonClasses({ variant: "primary", size: "lg", className: "mt-7" })}>
                Mehr zum Aufsteller
              </Link>
            </div>
            <div className="mx-auto w-[62%] max-w-[250px] md:w-full md:max-w-[320px]">
              <WoodStand title="Entwurf des Aufstellers: runder, schräg angeschnittener Block aus Nussbaumholz mit Messingring und dem Kaffeekumpel-Logo" />
            </div>
          </div>
        </section>

        {/* Vertrauen */}
        <section className={`${WRAP} pt-16 sm:pt-28`}>
          <SectionHeading title="Ohne Konto, ohne Tracking, ohne Haken." />
          <dl className="mt-10 grid gap-x-12 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {trust.map((item) => (
              <div key={item.title}>
                <dt className="kk-h3 text-espresso">{item.title}</dt>
                <dd className="mt-2 max-w-[24rem] leading-relaxed text-roest">{item.body}</dd>
              </div>
            ))}
            <div className="flex items-end">
              <Link href="/datenschutz" className="kk-link inline-flex min-h-[44px] items-center">
                Datenschutzerklärung lesen
              </Link>
            </div>
          </dl>
        </section>

        {/* App-Hinweis */}
        <section className={`${WRAP} pt-16 sm:pt-28`}>
          <SectionHeading
            title="Kaffeekumpel aufs Handy legen"
            lead="Fürs iPhone gibt es die App, auf Android legst du Kaffeekumpel als Web-App auf den Startbildschirm. Beides greift auf dieselben Kassen zu."
          />
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <div className="rounded-4xl bg-papier p-6 shadow-warm sm:p-8">
              <Badge tone="salbei">Jetzt im App Store</Badge>
              <h3 className="kk-h3 mt-4 text-espresso">iPhone</h3>
              <p className="mt-2 leading-relaxed text-roest">
                Die App ist kostenlos. Kürzel eingeben oder den QR-Code an der Maschine scannen, schon bist du in deiner Kasse.
              </p>
              <a
                href={APP_STORE_URL}
                className={buttonClasses({ variant: "primary", size: "lg", className: "mt-6" })}
                rel="noopener"
              >
                Im App Store laden
              </a>
            </div>
            <div className="rounded-4xl bg-papier p-6 shadow-warm sm:p-8">
              <Badge tone="holz">Als Web-App</Badge>
              <h3 className="kk-h3 mt-4 text-espresso">Android</h3>
              <ol className="mt-3 list-decimal space-y-1.5 pl-5 leading-relaxed text-roest marker:font-semibold marker:text-nuss">
                <li>Kaffeekumpel in Chrome öffnen.</li>
                <li>Oben rechts auf das Menü mit den drei Punkten tippen.</li>
                <li>„Zum Startbildschirm hinzufügen“ oder „App installieren“ wählen.</li>
              </ol>
            </div>
          </div>
        </section>

        {/* Abschluss */}
        <section className={`${WRAP} pt-20 text-center sm:pt-32`}>
          <h2 className="kk-h2 mx-auto max-w-[18ch] text-espresso">Schick die Strichliste in den Ruhestand.</h2>
          <p className="kk-lead mx-auto mt-4 max-w-[32rem] text-roest">Kasse anlegen, QR-Code an die Maschine, ersten Kaffee eintragen.</p>
          <Link href="/new" className={buttonClasses({ variant: "accent", size: "xl", className: "mt-8" })}>
            Kaffeekasse anlegen
          </Link>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
