import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/marketing/site-header";
import { SiteFooter } from "@/components/marketing/site-footer";

export const metadata: Metadata = {
  title: "Impressum",
  description: "Anbieterkennzeichnung nach § 5 DDG und § 18 Abs. 2 MStV.",
  alternates: { canonical: "/impressum" },
};

/**
 * Impressum. Angaben identisch mit felixventures.de, quickalert.eu und
 * planumplants.de (Stand 15.11.2026): öffentliche Anschrift über die
 * c/o-Zustelladresse, nicht die Geschäftsadresse laut Gewerbeanmeldung.
 */
export default function ImpressumPage() {
  return (
    <>
    <SiteHeader current="recht" />
    <main className="px-5 pt-10 sm:px-8 sm:pt-16 max-w-2xl mx-auto text-espresso">
      <h1 className="kk-h2 mb-8">Impressum</h1>

      <section className="space-y-8 leading-relaxed">
        <div>
          <h2 className="font-display text-xl font-semibold mb-2 text-espresso">Angaben gemäß § 5 DDG</h2>
          <p>
            Felix Ventures, Felix Georg Bredl
            <br />
            Einzelunternehmen
            <br />
            c/o Autorenglück #43669
            <br />
            Albert-Einstein-Str. 47
            <br />
            02977 Hoyerswerda
            <br />
            Deutschland
          </p>
        </div>

        <div>
          <h2 className="font-display text-xl font-semibold mb-2 text-espresso">Kontakt</h2>
          <p>
            Telefon:{" "}
            <a className="underline underline-offset-4" href="tel:+4915119784023">
              +49 151 19784023
            </a>
            <br />
            E-Mail:{" "}
            <a
              className="underline underline-offset-4"
              href="mailto:felix.ventures.contact@proton.me"
            >
              felix.ventures.contact@proton.me
            </a>
          </p>
          <p className="mt-2 text-sm text-roest">
            Maßgeblich für rechtsverbindliche Zustellungen im Sinne des § 5 DDG
            ist{" "}
            <a className="underline underline-offset-4" href="mailto:felix-bredl@gmx.de">
              felix-bredl@gmx.de
            </a>
            .
          </p>
        </div>

        <div>
          <h2 className="font-display text-xl font-semibold mb-2 text-espresso">Steuerliche Angaben</h2>
          <p>Umsatzsteuer-Identifikationsnummer gemäß § 27a UStG: DE461810782</p>
        </div>

        <div>
          <h2 className="font-display text-xl font-semibold mb-2 text-espresso">
            Redaktionell verantwortlich (§ 18 Abs. 2 MStV)
          </h2>
          <p>
            Felix Georg Bredl
            <br />
            c/o Autorenglück #43669, Albert-Einstein-Str. 47, 02977 Hoyerswerda,
            Deutschland
          </p>
        </div>

        <div>
          <h2 className="font-display text-xl font-semibold mb-2 text-espresso">
            Verbraucherstreitbeilegung / Universalschlichtungsstelle
          </h2>
          <p className="text-roest">
            Wir sind nicht bereit oder verpflichtet, an Streitbeilegungsverfahren
            vor einer Verbraucherschlichtungsstelle teilzunehmen. Hinweis: Die
            frühere EU-Plattform zur Online-Streitbeilegung (OS-Plattform) wurde
            eingestellt.
          </p>
        </div>

        <div>
          <h2 className="font-display text-xl font-semibold mb-2 text-espresso">Hinweis zu Werbelinks</h2>
          <p className="text-roest">
            Einige Links auf Kaffeekumpel sind Werbelinks (Affiliate-Links) und als „Werbelink“ gekennzeichnet. Kauft ihr
            darüber ein, erhalten wir eine Provision; der Preis ändert sich für euch nicht. Als Amazon-Partner verdiene ich
            an qualifizierten Verkäufen.
          </p>
        </div>

        <p>
          Hinweise zum Umgang mit euren Daten stehen in der{" "}
          <Link className="underline underline-offset-4" href="/datenschutz">
            Datenschutzerklärung
          </Link>
          .
        </p>
      </section>
    </main>
    <SiteFooter />
    </>
  );
}
