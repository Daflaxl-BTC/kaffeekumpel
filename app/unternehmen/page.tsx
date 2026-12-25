import type { Metadata } from "next";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { hostingProvider, vercelAnalyticsEnabled } from "@/lib/hosting";
import { SiteHeader } from "@/components/marketing/site-header";
import { SiteFooter } from "@/components/marketing/site-footer";

export const metadata: Metadata = {
  title: "Für Unternehmen: Datenschutz und Sicherheit",
  description:
    "Was Kaffeekumpel im Betrieb speichert, wer es sieht und wie es geschützt ist. Mit Büro-Modus, geschlossenem Beitritt, Protokoll und Tabellen für die Buchhaltung.",
  alternates: { canonical: "/unternehmen" },
};

/**
 * Sachliche Seite für IT, Datenschutz und Betriebsrat. Jede Aussage hier muss dem
 * Code entsprechen: Büro-Modus (lib/office-mode.ts), Anmeldung (lib/auth), Protokoll
 * (lib/api/audit.ts), Tabellen (lib/api/export.ts), Header (next.config.ts).
 * Wer dort etwas ändert, ändert diesen Text mit.
 */

const CONTACT = "felix.ventures.contact@proton.me";

function Block({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-8 border-t border-holz-200 py-10 lg:grid lg:grid-cols-[minmax(0,0.42fr)_minmax(0,1fr)] lg:gap-12">
      <h2 className="kk-h3 text-espresso">{title}</h2>
      <div className="mt-4 max-w-[44rem] space-y-4 leading-relaxed text-roest lg:mt-0 [&_strong]:font-semibold [&_strong]:text-espresso">
        {children}
      </div>
    </section>
  );
}

export default function UnternehmenPage() {
  const hetzner = hostingProvider() === "hetzner";
  return (
    <>
      <SiteHeader current="unternehmen" />
      <main className="mx-auto w-full max-w-[1180px] px-5 pt-10 text-espresso sm:px-8 sm:pt-16">
        <div className="max-w-[46rem] pb-12">
          <h1 className="kk-h1 !text-[clamp(2.2rem,1.3rem+3.6vw,3.6rem)]">Eine Kaffeekasse, die niemanden überwacht.</h1>
          <p className="kk-lead mt-5 text-roest">
            Diese Seite beantwortet die Fragen, die IT, Datenschutz und Betriebsrat vor der ersten Tasse stellen: Was wird
            gespeichert, wer sieht es, und wie ist es geschützt?
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/new" className={buttonClasses({ variant: "accent", size: "lg" })}>
              Kaffeekasse anlegen
            </Link>
            <a
              href={`mailto:${CONTACT}?subject=${encodeURIComponent("Kaffeekumpel im Unternehmen")}`}
              className={buttonClasses({ variant: "secondary", size: "lg" })}
            >
              Frage stellen
            </a>
          </div>
        </div>

        <Block id="buero-modus" title="Der Büro-Modus">
          <p>
            Eine digitale Strichliste kennt Uhrzeiten. Im Betrieb darf daraus kein Bild entstehen, wer wann Pause macht.
            Die Verwaltung der Kasse schaltet deshalb mit einem Tipp den Büro-Modus ein. Dann gilt:
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong>Kaffees anderer verlassen den Server nicht.</strong> Sie fehlen im Verlauf, in der Live-Anzeige und
              in der App.
            </li>
            <li>
              Die Kaffeerunde bleibt. Wer die Kollegen zur Pause ruft, tut das von sich aus, und der Ruf kommt sofort bei
              allen an.
            </li>
            <li>Einkäufe und Putzdienste anderer erscheinen nur mit Datum, ohne Uhrzeit.</li>
            <li>Die Stände aller sieht nur die Verwaltung. Sie braucht sie, um abzurechnen.</li>
            <li>Es gibt keine Rangliste. Der Rückblick zeigt Summen der Kasse und die eigene Karte.</li>
            <li>Es gehen keine Daten an einen KI-Anbieter, auch keine Summen.</li>
          </ul>
          <p>
            Gespeichert bleibt der Zeitpunkt jeder Buchung, denn daraus entsteht die Abrechnung. Ob euer Betriebsrat
            mitbestimmt (§ 87 Abs. 1 Nr. 6 BetrVG), klärt ihr am besten vorab mit ihm. Schaltet jemand den Büro-Modus aus,
            steht das im Protokoll, das alle Mitglieder lesen können.
          </p>
        </Block>

        <Block title="Was gespeichert wird">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Name der Kasse, Tassenpreis, Einstellungen</li>
            <li>je Mitglied ein selbst gewählter Name, ein Kürzel genügt; freiwillig E-Mail und PayPal-Name</li>
            <li>Buchungen mit Zeitpunkt: Kaffee, Einkauf, Nachfüllen, Putzen</li>
            <li>Abrechnungen und Überweisungen mit Status</li>
            <li>das Protokoll der Verwaltung, zwölf Monate</li>
          </ul>
          <p>
            Es gibt keine Passwörter, keine Verbindung zu eurem Verzeichnisdienst und keine Bankdaten. Bezahlt wird außerhalb
            von Kaffeekumpel, auf Wunsch über einen PayPal-Link. Jedes Mitglied kann seine Daten als Datei herunterladen und
            die Kasse verlassen; Name, E-Mail und PayPal-Name werden dabei sofort gelöscht.
          </p>
        </Block>

        <Block id="sicherheit" title="Wie es geschützt ist">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong>Zugang:</strong> Neue Geräte brauchen einen sechsstelligen Einmalcode. Er liegt nur als Prüfsumme in
              der Datenbank, gilt 15 Minuten per E-Mail oder 24 Stunden von der Verwaltung und verfällt nach fünf
              Fehlversuchen.
            </li>
            <li>
              <strong>Beitritt:</strong> Wer den QR-Code kennt, kann beitreten, solange ihr das wollt. Die Verwaltung kann den
              Beitritt schließen und Mitglieder selbst anlegen.
            </li>
            <li>
              <strong>Geräte:</strong> Verlorene Handys lassen sich sofort abmelden, vom Mitglied selbst oder von der
              Verwaltung.
            </li>
            <li>
              <strong>Datenbank:</strong> Zugriffe laufen über unseren Server, der Mitgliedschaft und Rolle bei jeder
              Anfrage prüft. Direkt mit der Datenbank spricht der Browser nur über den Live-Kanal, und der liefert
              ausschließlich neue Buchungen der eigenen Kasse. Im Büro-Modus sind das nur ausgerufene
              Kaffeerunden.
            </li>
            <li>
              <strong>Übertragung:</strong> ausschließlich verschlüsselt (HTTPS mit HSTS). Die Seiten laden keine fremden
              Skripte und lassen sich nicht in andere Seiten einbetten.
            </li>
            <li>
              <strong>Abrechnung:</strong> Beträge werden in ganzen Cent gerechnet und in einem Schritt abgeschlossen. Falsche
              Buchungen werden storniert, nicht gelöscht.
            </li>
          </ul>
          <p>
            Eine Schwachstelle gefunden? Schreib an{" "}
            <a className="kk-link" href={`mailto:${CONTACT}?subject=${encodeURIComponent("Sicherheitshinweis")}`}>
              {CONTACT}
            </a>
            .
          </p>
        </Block>

        <Block title="Wo die Daten liegen">
          {hetzner ? (
            <p>Website und Datenbank laufen auf einem eigenen Server in Deutschland bei der Hetzner Online GmbH.</p>
          ) : (
            <>
              <p>
                Die Datenbank liegt in Frankfurt am Main, dort laufen auch die Serverfunktionen. Betrieben werden beide von
                US-Unternehmen; ein Zugriff aus den USA ist deshalb rechtlich nicht ausgeschlossen. Diese Dienste sind
                beteiligt:
              </p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>Vercel Inc.: Website und Serverfunktionen{vercelAnalyticsEnabled() ? ", Reichweitenmessung ohne Cookies" : ""}</li>
                <li>Supabase Inc.: Datenbank</li>
                <li>Resend (Plus Five Five, Inc.): Versand der Zugangscodes, nur an Mitglieder mit hinterlegter E-Mail</li>
                <li>Anthropic PBC: Texte im Rückblick und Tageshinweis, im Büro-Modus nicht beteiligt</li>
              </ul>
            </>
          )}
          <p>
            Alles Weitere steht in der{" "}
            <Link className="kk-link" href="/datenschutz">
              Datenschutzerklärung
            </Link>
            . Braucht ihr einen Vertrag zur Auftragsverarbeitung (Art. 28 DSGVO), schreibt uns.
          </p>
        </Block>

        <Block title="Für die Verwaltung">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Mehrere Personen können die Kasse verwalten, auch in Vertretung.</li>
            <li>Stand, Abrechnungen und Einkäufe gibt es als Tabelle für Excel. Einzelne Kaffees stehen in keiner davon.</li>
            <li>Der Kostenrechner schlägt einen kostendeckenden Tassenpreis vor. Eine Preisänderung gilt nur für neue Tassen.</li>
            <li>Kaffeekumpel läuft im Browser und als iPhone-App. Im Firmennetz genügt der Zugriff auf www.kaffeekumpel.eu.</li>
          </ul>
        </Block>
      </main>
      <SiteFooter />
    </>
  );
}
