# Textbausteine für die Datenschutzerklärung (Relaunch 1.0)

Für den Gestaltungs-Agenten zum Einbau in `app/datenschutz/page.tsx`. Die Texte beschreiben genau das,
was der Code tut (Stand Commit dieses Dokuments). Wer den Code ändert, ändert den Text mit.

**Vor Veröffentlichung prüfen (nicht aus dem Code ableitbar):**
- Anschriften der Partner gegen deren aktuelles Impressum abgleichen (unten nach bestem Wissen angegeben).
- Die Bausteine 1 und 2 nur aufnehmen, wenn die jeweilige Partner-ID in Vercel gesetzt ist
  (`AWIN_AFFILIATE_ID`, `AMAZON_PARTNER_TAG`). Ohne ID sind es gewöhnliche Links ohne Tracking;
  dann genügt Baustein 3 und der allgemeine Hinweis auf externe Links.
- Der Satz „Als Amazon-Partner verdiene ich an qualifizierten Verkäufen.“ muss wortgleich bleiben.
  Er wird auf Seiten mit getrackten Amazon-Links bereits vom Code ausgegeben (`AMAZON_DISCLOSURE`
  in `lib/affiliate.ts`); in der Datenschutzerklärung steht er zusätzlich.

## Abschnitt „Empfehlungen und Werbelinks“

### 1. Was wir anzeigen

In der Kasse, auf der Seite „Vorrat und Pflege“ und auf der Seite „Empfehlungen“ zeigen wir Links zu
Händlern, bei denen es Bohnen, Reinigungstabletten, Entkalker und Milchsystemreiniger gibt. Links, an
denen wir verdienen, sind mit „Werbelink“ gekennzeichnet. Kauft ihr über einen solchen Link ein,
erhalten wir vom Händler eine Provision. Für euch ändert sich der Preis nicht. Ein Klick oder Kauf
hat keinen Einfluss auf eure Kasse, eure Salden oder die Putzbörse.

### 2. Was bei einem Klick passiert

Ein Klick führt zunächst über unsere eigene Adresse `kaffeekumpel.eu/r/…`. Dabei speichern wir
ausschließlich, welcher Link angeklickt wurde und wann. Wir speichern dazu keine IP-Adresse, keine
Angaben zu eurem Gerät, keinen Bezug zu eurer Kasse oder eurem Namen und setzen kein Cookie. Diese
Zählung ist nicht personenbezogen; sie hilft uns zu verstehen, welche Empfehlungen nützlich sind
(Art. 6 Abs. 1 lit. f DSGVO, soweit überhaupt personenbezogene Daten berührt sind).

Danach leiten wir euch zum Händler weiter. Ab dort gilt dessen Datenschutzerklärung:

- **roastmarket über Awin.** Links zu roastmarket laufen über das Partnernetzwerk der AWIN AG,
  Otto-Ostrowski-Straße 1A, 10249 Berlin. Awin erkennt über den Link und über eigene Cookies oder
  vergleichbare Techniken auf seiner Seite, dass ihr von Kaffeekumpel kommt, damit ein Kauf uns
  zugeordnet werden kann. Wir erhalten von Awin nur zusammengefasste Angaben zu Klicks und
  Provisionen, keine Angaben dazu, wer gekauft hat.
- **Amazon.** Links zu Amazon enthalten unsere Partnerkennung. Anbieter ist die Amazon Europe Core
  S.à r.l., 38 avenue John F. Kennedy, L-1855 Luxemburg. Amazon setzt auf seiner Seite eigene
  Cookies, um einen Kauf unserer Empfehlung zuzuordnen. Wir erfahren nicht, wer gekauft hat.
  Als Amazon-Partner verdiene ich an qualifizierten Verkäufen.

Wir geben bei der Weiterleitung keine Daten aus eurer Kasse an die Händler weiter. Die Weiterleitung
übermittelt auch keine Herkunftsadresse (Referrer) mit dem Namen oder Kürzel eurer Kasse.

### 3. Links ohne Kennzeichnung

Links ohne den Hinweis „Werbelink“ sind gewöhnliche Verweise auf die Seite eines Händlers. Wir
verdienen daran nichts. Auch hier zählen wir nur, welcher Link wann angeklickt wurde.

## Abschnitt „Kurze Hinweise in der Kasse“ (Tagesimpuls)

In der Kasse zeigen wir einen kurzen Satz zur Lage des Tages, zum Beispiel wie viele Tassen heute
schon eingetragen sind. Ist die Funktion aktiv, lassen wir diesen Satz höchstens einmal je Kasse und
Tag von einem Sprachmodell der Anthropic PBC formulieren. Dafür übermitteln wir ausschließlich
Zahlen: Tassen heute und in den letzten sieben Tagen, Anzahl der aktiven Mitglieder, Anzahl offener
Aufgaben, geschätzte Reichweite der Bohnen in Tagen und den Wochentag. Namen von Personen oder
Kassen übermitteln wir nicht. Das Ergebnis speichern wir für den Tag zwischen. Die Bohnenprognose
und die übliche Kaffeezeit berechnen wir selbst, ohne Sprachmodell.

## Abschnitt „Schilder mit NFC und QR-Code“

Schilder für die Maschine tragen eine feste Adresse der Form `kaffeekumpel.eu/n/<Code>`. Zu jedem
Code speichern wir, mit welcher Kasse er verbunden ist, wann er verbunden wurde und welches Mitglied
ihn verbunden hat. Wer den Code auf dem Schild kennt, kann sehen, zu welcher Kasse es gehört, und
gelangt auf deren Beitrittsseite. Während des Einrichtens merken wir uns den Code bis zu zwei Stunden
in einem technisch notwendigen Cookie (`kk_pending_tag`), damit ihr das Schild nach dem Anlegen oder
Betreten einer Kasse verbinden könnt.
