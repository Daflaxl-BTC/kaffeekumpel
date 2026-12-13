import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { WoodStand } from "@/components/brand/wood-stand";
import { SiteHeader } from "@/components/marketing/site-header";
import { SiteFooter } from "@/components/marketing/site-footer";

export const metadata: Metadata = {
  title: "Der Aufsteller für die Kaffeemaschine",
  description:
    "Ein kleines, schräges Holzstück mit NFC-Chip für eure Kaffeekasse: Handy dranhalten, fertig. Erste Muster sind in Arbeit, vormerken per E-Mail.",
  alternates: { canonical: "/aufsteller" },
};

const CONTACT = "felix.ventures.contact@proton.me";
const MAILTO =
  `mailto:${CONTACT}` +
  `?subject=${encodeURIComponent("Aufsteller vormerken")}` +
  `&body=${encodeURIComponent(
    "Hallo,\n\nbitte merkt mich für den Kaffeekumpel-Aufsteller vor.\n\nWir sind ungefähr ___ Personen an der Maschine.\n\nViele Grüße",
  )}`;

export default function AufstellerPage() {
  const facts = [
    {
      title: "Antippen statt suchen",
      body: "Im Holz sitzt ein NFC-Chip. Handy dranhalten, und eure Kasse öffnet sich. Das funktioniert mit aktuellen iPhones und den meisten Android-Geräten, ohne zusätzliche App.",
    },
    {
      title: "Schräg, damit man ihn sieht",
      body: "Die Fläche ist schräg angeschnitten und zeigt zu dir, wenn du vor der Maschine stehst. Geplant sind geöltes Nussbaumholz, ein Messingring um die Stelle zum Dranhalten und rund 6 cm Durchmesser bei gut 4 cm Höhe.",
    },
    {
      title: "Gehört fest zu eurer Kasse",
      body: "Jeder Aufsteller trägt eine eigene Adresse. Beim ersten Antippen verbindest du ihn mit eurer Kasse, danach führt er alle direkt dorthin.",
    },
  ];

  return (
    <>
      <SiteHeader current="aufsteller" />
      <main className="mx-auto w-full max-w-[1180px] px-5 pt-10 sm:px-8 sm:pt-16">
        <section className="grid items-center gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
          <div className="max-w-[38rem]">
            <Badge tone="holz" dot>
              Erste Muster sind in Arbeit
            </Badge>
            <h1 className="kk-h1 mt-5 !text-[clamp(2.3rem,1.3rem+4vw,4rem)]">Handy dranhalten, fertig.</h1>
            <p className="kk-lead mt-5 text-roest">
              Der Aufsteller ist ein kleiner runder Block aus massivem Holz, der neben eurer Kaffeemaschine steht. Wer sein Handy an die schräge Fläche
              hält, landet direkt in eurer Kasse und trägt mit einem Tipp seinen Kaffee ein.
            </p>
            <p className="mt-4 leading-relaxed text-roest">
              Noch gibt es ihn nicht zu kaufen. Wir bauen gerade die ersten Muster. Wenn du Bescheid bekommen möchtest, sobald es so weit ist,
              schreib uns eine kurze E-Mail.
            </p>
            <a href={MAILTO} className={buttonClasses({ variant: "accent", size: "xl", className: "mt-8" })}>
              Per E-Mail vormerken
            </a>
            <p className="mt-3 max-w-[32rem] text-sm leading-relaxed text-roest">
              Öffnet dein E-Mail-Programm mit einer vorbereiteten Nachricht an {CONTACT}. Wir nutzen deine Adresse nur, um dir zu antworten.
            </p>
          </div>
          <div className="kk-wood relative mx-auto flex aspect-[5/4] w-full max-w-[460px] items-end justify-center overflow-hidden rounded-5xl px-6 pb-[7%] pt-8 shadow-warm-lg lg:aspect-square">
            <div className="absolute inset-x-0 top-0 h-[64%] bg-hafer" aria-hidden="true" />
            <div className="relative w-[50%] lg:w-[70%]">
              <WoodStand title="Entwurf des Aufstellers: runder, schräg angeschnittener Block aus Nussbaumholz mit Messingring und dem Kaffeekumpel-Logo" />
            </div>
          </div>
        </section>

        <section className="pt-16 sm:pt-24">
          <dl className="grid gap-x-12 gap-y-9 md:grid-cols-3">
            {facts.map((f) => (
              <div key={f.title}>
                <dt className="kk-h3 text-espresso">{f.title}</dt>
                <dd className="mt-2 max-w-[24rem] leading-relaxed text-roest">{f.body}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-16 rounded-5xl bg-hafer px-6 py-10 sm:mt-24 sm:px-12 sm:py-12">
          <h2 className="kk-h3 text-espresso">Geht auch ohne Aufsteller</h2>
          <p className="mt-2 max-w-[38rem] leading-relaxed text-roest">
            Jede Kasse bekommt sofort einen QR-Code zum Ausdrucken. Den klebst du an die Maschine, und es kann losgehen.
          </p>
          <Link href="/new" className={buttonClasses({ variant: "primary", size: "lg", className: "mt-6" })}>
            Kaffeekasse anlegen
          </Link>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
