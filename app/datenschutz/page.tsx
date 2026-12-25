import Link from "next/link";
import type { Metadata } from "next";
import { privacyHostingText, vercelAnalyticsEnabled } from "@/lib/hosting";
import { AMAZON_DISCLOSURE, SPONSORED_LABEL, getPublicRecommendations, type AffiliateEnv } from "@/lib/affiliate";
import { SiteHeader } from "@/components/marketing/site-header";
import { SiteFooter } from "@/components/marketing/site-footer";

export const metadata: Metadata = {
  title: "Datenschutz",
  description: "Datenschutzerklärung nach Art. 13 DSGVO.",
  alternates: { canonical: "/datenschutz" },
};

/**
 * Datenschutzerklärung. Beschreibt die Datenflüsse, wie sie im Code stehen
 * (Stand 18.11.2026). Jede Änderung an Datenflüssen (neuer Dienst, neue
 * Felder, Magic Link, E-Mail-Versand) muss hier nachgezogen werden.
 *
 * Relaunch 1.0 (13.12.2026): Abschnitte zu Werbelinks, Tagesimpuls und Schildern
 * ergänzt. Vorlage: docs/relaunch/datenschutz-affiliate.md (beschreibt den Code).
 * Die Absätze zu Awin und Amazon erscheinen nur, wenn die jeweilige Partner-ID
 * gesetzt ist (lib/affiliate.ts); ohne ID sind es gewöhnliche Links.
 * Anschriften der Partner stehen bewusst nur mit Ort: vor Veröffentlichung
 * gegen deren aktuelles Impressum prüfen und ergänzen.
 */

function Abschnitt({ titel, children }: { titel: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="font-display text-xl font-semibold mb-2 text-espresso">{titel}</h2>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

export default function DatenschutzPage() {
  // Abschnitt 4 hängt vom Betriebsort ab (HOSTING_PROVIDER, siehe lib/hosting.ts).
  const hosting = privacyHostingText();
  // Vercel Web Analytics gibt es nur auf Vercel; auf Hetzner entfällt Abschnitt 5,
  // die folgenden Abschnitte rücken auf.
  const analytics = vercelAnalyticsEnabled();
  const nr = (base: number) => (analytics ? base : base - 1);
  // Welche Partnerlinks sind tatsächlich getrackt? Danach richten sich die Absätze in Abschnitt 10.
  const recs = getPublicRecommendations();
  const awinTracked = recs.some((r) => r.partner === "roastmarket" && r.sponsored);
  const amazonTracked = recs.some((r) => r.partner === "amazon" && r.sponsored);
  // Trägt auch die App den Partnertag (AMAZON_TAG_IN_APP)? Der Text muss dem Verhalten folgen.
  const amazonTrackedInApp = getPublicRecommendations(process.env as AffiliateEnv, "app").some(
    (r) => r.partner === "amazon" && r.sponsored,
  );
  return (
    <>
    <SiteHeader current="recht" />
    <main className="px-5 pt-10 sm:px-8 sm:pt-16 max-w-2xl mx-auto text-espresso [&_a]:underline-offset-4 [&_code]:rounded [&_code]:bg-hafer [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-[0.9em]">
      <h1 className="kk-h2 mb-2">Datenschutz&shy;erklärung</h1>
      <p className="text-sm text-roest mb-8">
        Stand: {hosting.stand}. Abschnitt {nr(8)} sowie Abschnitte {nr(10)} bis {nr(12)} ergänzt am 13. Dezember 2026, Abschnitt 2 um die Anmeldung per Code und Abschnitt {nr(10)} um das Amazon EU-Partnerprogramm ergänzt am 19. Dezember 2026, Abschnitte {nr(6)} und {nr(8)} um Jahresrückblick, Storno und Missbrauchsschutz ergänzt am 20. Dezember 2026, Abschnitt 3 (Cookies) und die Angaben zu Amazon-Links in der App in Abschnitt {nr(10)} aktualisiert am 25. Dezember 2026, Büro-Modus, Protokoll und Datenexport in den Abschnitten 2, {nr(6)}, {nr(8)}, {nr(9)} und {nr(11)} ergänzt am 25. Dezember 2026.
      </p>

      <section className="space-y-8 leading-relaxed">
        <Abschnitt titel="1. Verantwortlicher">
          <p>
            Felix Ventures, Felix Georg Bredl
            <br />
            c/o Autorenglück #43669, Albert-Einstein-Str. 47, 02977 Hoyerswerda, Deutschland
            <br />
            E-Mail:{" "}
            <a className="underline underline-offset-4" href="mailto:felix.ventures.contact@proton.me">
              felix.ventures.contact@proton.me
            </a>
            , Telefon: +49 151 19784023
          </p>
          <p>Weitere Angaben stehen im <Link className="underline underline-offset-4" href="/impressum">Impressum</Link>.</p>
        </Abschnitt>

        <Abschnitt titel="2. Was Kaffeekumpel verarbeitet">
          <p>
            Kaffeekumpel funktioniert ohne Benutzerkonto. Gespeichert wird nur, was ihr selbst eintragt:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>der Name der Gruppe, der Kaffeepreis und die Währung,</li>
            <li>der Name, den jedes Mitglied wählt (ein Spitzname genügt),</li>
            <li>freiwillig eine E-Mail-Adresse und ein PayPal-Name im eigenen Profil,</li>
            <li>Einträge mit Zeitpunkt: getrunkene Kaffees, Einkäufe mit Betrag, Nachfüllen, Putzen,</li>
            <li>Abrechnungen und die daraus folgenden Überweisungen zwischen Mitgliedern,</li>
            <li>
              ein Protokoll, was die Verwaltung an Einstellungen, Zugängen und Abrechnungen geändert hat (wer, was,
              wann).
            </li>
          </ul>
          <p>
            Zweck ist allein die Kaffeekasse: Strichliste, Putzplan und Abrechnung innerhalb eurer
            Gruppe. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO, die Nutzung des Dienstes. Trägt ein
            Mitglied den Namen einer anderen Person ein, stützen wir die Verarbeitung auf Art. 6 Abs. 1
            lit. f DSGVO; unser berechtigtes Interesse ist die gemeinsame Abrechnung, die ohne Namen
            nicht möglich wäre.
          </p>
          <p>
            Wer den sechsstelligen Gruppencode oder den QR-Code kennt, kann der Gruppe beitreten und
            ihre Einträge sehen. Gebt den Code deshalb nur an Personen weiter, die zur Gruppe gehören.
          </p>
          <p>
            Die Verwaltung kann den Büro-Modus einschalten. Dann sehen Mitglieder nicht, wann oder wie viel andere
            trinken; Einkäufe und Putzdienste anderer erscheinen ohne Uhrzeit, und die Stände aller sieht nur die
            Verwaltung. Wer eine Kaffeerunde ausruft, erscheint dagegen bei allen mit Name und Uhrzeit. Gespeichert werden die Zeitpunkte weiterhin, weil die Abrechnung sie braucht.
          </p>
          <p>
            Als bereits vorhandenes Mitglied meldet ihr euch auf einem neuen Gerät mit einem
            sechsstelligen Einmalcode an. Habt ihr im Profil eine E-Mail-Adresse hinterlegt, schicken
            wir den Code dorthin; sonst erzeugt ihn die Verwaltung eurer Gruppe. Wir speichern davon nur
            eine Prüfsumme, den Zeitpunkt und die Zahl der Fehlversuche; ein E-Mail-Code gilt 15 Minuten,
            einer der Verwaltung 24 Stunden. Für den Versand nutzen wir den Dienst Resend der Plus Five
            Five, Inc., 2261 Market Street #5039, San Francisco, CA 94114, USA, als Auftragsverarbeiter
            (Art. 28 DSGVO). Resend erhält dafür eure E-Mail-Adresse, euren Namen in der Gruppe, den
            Namen der Gruppe und den Code. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO; die
            Übermittlung in die USA stützt sich auf den Angemessenheitsbeschluss zum EU-US Data Privacy
            Framework, hilfsweise auf die EU-Standardvertragsklauseln (Art. 46 Abs. 2 lit. c DSGVO).
            Andere E-Mails verschicken wir nicht.
          </p>
        </Abschnitt>

        <Abschnitt titel="3. Cookies">
          <p>
            Damit ihr nicht bei jedem Besuch erneut beitreten müsst, setzt Kaffeekumpel je Kasse ein
            Cookie (<code>kk_session_</code> und das Kürzel der Kasse) sowie eines für die zuletzt besuchte
            Kasse (<code>kk_session</code>). Sie enthalten in signierter Form den Gruppencode, eure
            Mitglieds-Kennung und euren Namen in der Gruppe, sind für Skripte nicht lesbar und laufen 90 Tage
            nach eurem letzten Besuch ab. In der App liegt dieselbe Anmeldung im Schlüsselbund eures Geräts
            und gilt höchstens 400 Tage. Beides ist für den Dienst unbedingt erforderlich (§ 25 Abs. 2 Nr. 2
            TDDDG); eine Einwilligung ist dafür nicht nötig. Weitere Cookies und Werbewerkzeuge setzen wir nicht ein
            {analytics ? "; zur cookielosen Reichweitenmessung siehe Abschnitt 5." : "."}
          </p>
          <p>
            Nur während ihr ein Schild für die Maschine einrichtet, kommt für höchstens zwei Stunden ein weiteres, ebenfalls
            technisch notwendiges Cookie hinzu (<code>kk_pending_tag</code>, siehe Abschnitt {nr(12)}).
          </p>
        </Abschnitt>

        <Abschnitt titel="4. Hosting und Datenbank">
          {hosting.paragraphs.map((text) => (
            <p key={text.slice(0, 32)}>{text}</p>
          ))}
        </Abschnitt>

        {analytics && (
        <Abschnitt titel="5. Reichweitenmessung (Vercel Web Analytics)">
          <p>
            Um zu sehen, wie viele Menschen Kaffeekumpel nutzen und welche Seiten aufgerufen werden,
            setzen wir Vercel Web Analytics der Vercel Inc. (Anschrift siehe Abschnitt 4) ein. Dabei
            werden keine Cookies gesetzt und nichts im Speicher eures Browsers abgelegt. Erfasst
            werden die aufgerufene Seite, die verweisende Seite, das Land sowie Browser,
            Betriebssystem und Gerätetyp. Um Besuche zählen zu können, bildet Vercel aus der Anfrage
            einen Hashwert, der nach 24 Stunden verworfen wird; die IP-Adresse wird dafür nicht
            gespeichert. Wir sehen nur zusammengefasste Zahlen und können daraus niemanden
            erkennen.
          </p>
          <p>
            Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO; unser berechtigtes Interesse ist, die
            Nutzung des Dienstes zu verstehen und ihn zu verbessern. Vercel arbeitet dabei als
            Auftragsverarbeiter; für die Übermittlung in die USA gilt das in Abschnitt 4 Gesagte. Ihr
            könnt der Messung widersprechen (Art. 21 DSGVO), etwa per E-Mail; ein Inhaltsblocker im
            Browser verhindert sie ebenfalls.
          </p>
        </Abschnitt>
        )}

        <Abschnitt titel={`${nr(6)}. Monats- und Jahresrückblick`}>
          <p>
            Wenn ein Mitglied einen Monats- oder Jahresrückblick abruft, lassen wir Überschrift, eine Anekdote und
            kurze persönliche Sätze von einem KI-Modell der Anthropic PBC, 548 Market St, PMB 90375,
            San Francisco, CA 94104, USA, formulieren. Dafür übermitteln wir nur Kennzahlen: Zeitraum, Anzahl
            der Mitglieder, Tassen, Beträge und Tagesverläufe. Namen von Personen und den Namen der
            Gruppe übermitteln wir nicht; den Namen setzen wir erst nach der Antwort bei uns ein.
          </p>
          <p>
            Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO; unser berechtigtes Interesse ist ein
            unterhaltsamer Rückblick auf Abruf. Die Übermittlung in die USA stützt sich auf die
            EU-Standardvertragsklauseln (Art. 46 Abs. 2 lit. c DSGVO). Ohne diese Funktion zu nutzen,
            geht nichts an Anthropic. Im Büro-Modus erstellen wir den Rückblick ganz ohne Sprachmodell; er zeigt dann nur
            Summen der Kasse und die eigenen Zahlen der abrufenden Person.
          </p>
        </Abschnitt>

        <Abschnitt titel={`${nr(7)}. Bezahlen über PayPal`}>
          <p>
            Kaffeekumpel wickelt keine Zahlungen ab. Bei einer Abrechnung erzeugen wir einen Link auf
            paypal.me mit dem PayPal-Namen der empfangenden Person und dem Betrag. Erst wenn ihr den
            Link öffnet, verarbeitet PayPal (Europe) S.à r.l. et Cie, S.C.A., 22-24 Boulevard Royal, 2449
            Luxembourg, eure Daten nach seiner eigenen Datenschutzerklärung.
          </p>
        </Abschnitt>

        <Abschnitt titel={`${nr(8)}. Speicherdauer`}>
          <p>
            Die Daten einer Gruppe speichern wir, solange die Gruppe genutzt wird. Auf Wunsch löschen wir
            eine Gruppe oder einzelne Angaben vollständig; schreibt uns dazu an die oben genannte
            Adresse. Um zu viele Anfragen in kurzer Zeit abzuwehren, zählt unser Hoster Vercel die
            Anfragen je IP-Adresse jeweils für eine Minute; auch unsere Anwendung nutzt IP-Adressen dafür
            nur kurz im Arbeitsspeicher (Art. 6 Abs. 1 lit. f DSGVO, Schutz vor Missbrauch).
          </p>
          <p>
            Buchungen bleiben gespeichert, damit Verlauf, Abrechnung und Jahresrückblick einer Gruppe
            vollständig sind. Eine stornierte Buchung bleibt als storniert markiert erhalten und zählt nicht
            mehr mit. Einträge im Protokoll löschen wir nach zwölf Monaten; darin stehen nur Kennungen, keine Namen.
            Entfernt die Verwaltung ein Mitglied, löschen wir dessen E-Mail-Adresse und
            PayPal-Namen; der Name bleibt bei den bisherigen Buchungen der Gruppe stehen.
          </p>
          <p>
            Eure eigenen Angaben könnt ihr selbst löschen: Unter „Mein Bereich“ gibt es den
            Punkt „Kasse verlassen“, in der App wie auf der Website. Dabei löschen wir sofort euren Namen,
            eure E-Mail-Adresse und euren PayPal-Namen. Eure Buchungen bleiben ohne Namen in der Kasse,
            damit die Abrechnung der übrigen Mitglieder stimmt (Art. 6 Abs. 1 lit. f DSGVO).
          </p>
          <p>
            Solange ihr noch Beträge offen habt oder das Geld der Kasse verwahrt, ist das Verlassen erst
            nach dem Ausgleich möglich: Bis dahin brauchen die übrigen Mitglieder eure Angaben für die
            Abrechnung (Art. 6 Abs. 1 lit. f DSGVO). Euer Recht auf Löschung nach Art. 17 DSGVO bleibt
            davon unberührt; schreibt uns in diesem Fall an die oben genannte Adresse.
          </p>
        </Abschnitt>

        <Abschnitt titel={`${nr(9)}. Eure Rechte`}>
          <p>
            Euer Profil, eure Buchungen und eure Überweisungen könnt ihr unter „Mein Bereich“ selbst herunterladen.
            Darüber hinaus habt ihr das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17),
            Einschränkung der Verarbeitung (Art. 18) und Datenübertragbarkeit (Art. 20). Soweit wir uns
            auf berechtigte Interessen stützen, könnt ihr der Verarbeitung aus Gründen, die sich aus eurer
            besonderen Situation ergeben, widersprechen (Art. 21). Eine E-Mail an die oben genannte
            Adresse genügt.
          </p>
          <p>
            Ihr könnt euch außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren, etwa beim
            Bayerischen Landesamt für Datenschutzaufsicht, Promenade 18, 91522 Ansbach,{" "}
            <a className="underline underline-offset-4" href="https://www.lda.bayern.de" rel="noopener noreferrer">
              www.lda.bayern.de
            </a>
            .
          </p>
        </Abschnitt>

        <Abschnitt titel={`${nr(10)}. Empfehlungen und Werbelinks`}>
          <p>
            In der Kasse, auf der Seite „Vorrat und Pflege“ und auf der Seite{" "}
            <Link className="underline underline-offset-4" href="/empfehlungen">Empfehlungen</Link> zeigen wir Links zu
            Händlern, bei denen es Bohnen, Reinigungstabletten, Entkalker und Milchsystemreiniger gibt. Links, an denen
            wir verdienen, sind mit „{SPONSORED_LABEL}“ gekennzeichnet. Kauft ihr über einen solchen Link ein, erhalten
            wir vom Händler eine Provision. Für euch ändert sich der Preis nicht. Ein Klick oder Kauf hat keinen Einfluss
            auf eure Kasse, eure Salden oder die Putzbörse.
          </p>
          <p>
            Ein Klick führt zunächst über unsere eigene Adresse <code>kaffeekumpel.eu/r/…</code>. Dabei speichern wir
            ausschließlich, welcher Link angeklickt wurde und wann. Wir speichern dazu keine IP-Adresse, keine Angaben
            zu eurem Gerät, keinen Bezug zu eurer Kasse oder eurem Namen und setzen kein Cookie. Diese Zählung ist nicht
            personenbezogen; sie hilft uns zu verstehen, welche Empfehlungen nützlich sind (Art. 6 Abs. 1 lit. f DSGVO,
            soweit überhaupt personenbezogene Daten berührt sind).
          </p>
          <p>
            Danach leiten wir euch zum Händler weiter. Ab dort gilt dessen Datenschutzerklärung. Wir geben bei der
            Weiterleitung keine Daten aus eurer Kasse an die Händler weiter. Die Weiterleitung übermittelt auch keine
            Herkunftsadresse (Referrer) mit dem Namen oder Kürzel eurer Kasse.
          </p>
          {awinTracked && (
            <p>
              Links zu roastmarket laufen über das Partnernetzwerk der AWIN AG, Berlin. Awin erkennt über den Link und
              über eigene Cookies oder vergleichbare Techniken auf seiner Seite, dass ihr von Kaffeekumpel kommt, damit
              ein Kauf uns zugeordnet werden kann. Wir erhalten von Awin nur zusammengefasste Angaben zu Klicks und
              Provisionen, keine Angaben dazu, wer gekauft hat.
            </p>
          )}
          {amazonTracked && (
            <p>
              Links zu Amazon {amazonTrackedInApp ? "auf dieser Website und in der iOS-App" : "auf dieser Website"}{" "}
              enthalten unsere Partnerkennung (Amazon EU-Partnerprogramm). Anbieter
              ist die Amazon Europe Core S.à r.l., 38 avenue John F. Kennedy, L-1855 Luxemburg. Amazon setzt auf seiner
              Seite eigene Cookies, um einen Kauf unserer Empfehlung zuzuordnen. Wir erfahren nicht, wer gekauft hat.{" "}
              {!amazonTrackedInApp && "In der iOS-App führen Amazon-Links bis auf Weiteres ohne Partnerkennung zum Händler. "}
              {AMAZON_DISCLOSURE}
            </p>
          )}
          <p>
            Links ohne den Hinweis „{SPONSORED_LABEL}“ sind gewöhnliche Verweise auf die Seite eines Händlers. Wir
            verdienen daran nichts. Auch hier zählen wir nur, welcher Link wann angeklickt wurde.
          </p>
        </Abschnitt>

        <Abschnitt titel={`${nr(11)}. Kurze Hinweise in der Kasse`}>
          <p>
            In der Kasse zeigen wir einen kurzen Satz zur Lage des Tages, zum Beispiel wie viele Tassen heute schon
            eingetragen sind. Im Büro-Modus gibt es diesen Satz nicht. Ist die Funktion aktiv, lassen wir diesen Satz höchstens einmal je Kasse und Tag von einem
            Sprachmodell der Anthropic PBC (Anschrift siehe Abschnitt {nr(6)}) formulieren. Dafür übermitteln wir
            ausschließlich Zahlen: Tassen heute und in den letzten sieben Tagen, Anzahl der aktiven Mitglieder, Anzahl
            offener Aufgaben, geschätzte Reichweite der Bohnen in Tagen und den Wochentag. Namen von Personen oder
            Kassen übermitteln wir nicht. Das Ergebnis speichern wir für den Tag zwischen. Die Bohnenprognose und die
            übliche Kaffeezeit berechnen wir selbst, ohne Sprachmodell. Rechtsgrundlage und Übermittlung in die USA wie
            in Abschnitt {nr(6)}.
          </p>
        </Abschnitt>

        <Abschnitt titel={`${nr(12)}. Schilder mit NFC und QR-Code`}>
          <p>
            Schilder für die Maschine tragen eine feste Adresse der Form <code>kaffeekumpel.eu/n/&lt;Code&gt;</code>. Zu
            jedem Code speichern wir, mit welcher Kasse er verbunden ist, wann er verbunden wurde und welches Mitglied
            ihn verbunden hat. Wer den Code auf dem Schild kennt, kann sehen, zu welcher Kasse es gehört, und gelangt
            auf deren Beitrittsseite. Während des Einrichtens merken wir uns den Code bis zu zwei Stunden in einem
            technisch notwendigen Cookie (<code>kk_pending_tag</code>), damit ihr das Schild nach dem Anlegen oder
            Betreten einer Kasse verbinden könnt.
          </p>
        </Abschnitt>
      </section>
    </main>
    <SiteFooter />
    </>
  );
}
