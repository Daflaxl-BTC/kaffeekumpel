# Kaffeekumpel 1.0 — verbindliche Spezifikation (Stand 2026-12-13)

Auftraggeber: Felix (Solo-Gründer, Felix Ventures). Ziel: Kaffeekumpel wird vom Referenzprojekt
zum Produkt. Heute werden Website (kaffeekumpel.eu, Next.js auf Vercel) und iPhone-App (SwiftUI)
fertiggestellt. Felix hat Plan, Mechanik und Veröffentlichung freigegeben.

## 0. Unverrückbare Regeln
- UI-Texte deutsch (Du-Form, warm, knapp), Bezeichner englisch. TypeScript strict, kein `any`.
- Geld nur in ganzen Cents (Integer). Keine Float-Arithmetik für Beträge.
- Schreibzugriffe nur serverseitig (Server Actions / Route Handler mit service_role). Der
  Service-Role-Key erscheint nie im Client-Bundle.
- Datenbank: NUR additive Migrationen (neue Tabellen, neue Spalten mit Default, neue Enum-Werte).
  Nichts löschen, nichts umbenennen, keine Daten ändern. In Produktion läuft eine echte Kasse
  ("SEW DO HN"); ihr Verhalten darf sich ohne Zutun des Admins nicht ändern.
- Der Code muss auch laufen, wenn die neuen Migrationen noch NICHT eingespielt sind
  (fehlende Tabelle/Spalte abfangen, Feature dann still ausblenden). Reihenfolge in Produktion:
  erst Migration, dann Deploy; trotzdem defensiv programmieren.
- Keine Secrets lesen, ausgeben, committen. `.env*` nie anfassen.
- PayPal bleibt reiner paypal.me-Deep-Link. Kein Zahlungsabwicklungs-Code.
- Keine erfundenen Kundenstimmen, Nutzerzahlen, Siegel oder Pressezitate. Nichts versprechen,
  was es nicht gibt (z. B. kein "Jetzt im App Store", solange nicht freigegeben: "Bald im App Store").
- Gestaltungsverbot: keine Gedankenstriche (—, –) in sichtbaren Texten, keine dekorativen Striche
  oder Trennlinien als Schmuck, keine Emoji als Logo-Ersatz, kein generischer KI-Look
  (kein lila Verlauf, keine Glasmorphismus-Karten, keine Icon-Kachel-Raster von der Stange).
- Barrierefreiheit: Kontrast mind. 4,5:1 für Text, Touch-Ziele mind. 44 px, `prefers-reduced-motion` achten.

## 1. Marke
Stimmung: warm, natürlich, handwerklich. Holz, Beige, Espresso. Ruhig und hochwertig, nicht verspielt.
Farben (Tailwind-Tokens sind auf dem Branch `relaunch-1.0` bereits angelegt):
- `crema` #F7F1E8 Seitenhintergrund · `hafer` #EFE5D6 Flächen zweiter Ordnung · `papier` #FFFCF7 Karten
- `holz-200` #E3CDAF · `holz-400` #C9A27A · `holz-600` #A67C52 (Eiche hell bis mittel)
- `nuss` #8B5A2B Primärfarbe · `roest` #5B3A1E Sekundärtext · `espresso` #2A1A0F Text, dunkle Flächen
- `kupfer` #B5622D Akzent für die eine wichtigste Aktion · `salbei` #6E8B6A Erfolg · `kirsche` #A8452F Fehler
- Die alte Skala `kaffee-50..900` bleibt bestehen (Abwärtskompatibilität).
Schrift: Überschriften `font-display` = Fraunces (variabel, weich, optische Größe), Fließtext
`font-sans` = Instrument Sans. Selbst gehostet (fontsource-Pakete oder lokale woff2), KEIN Abruf
bei Google zur Laufzeit. CSS-Variablen `--font-display`, `--font-text`. iOS: Serif = `.serif`-Design
(New York) für Überschriften, SF Pro Rounded für Zahlen/Buttons.
Logo-Dateien liegen (sobald fertig) unter `/home/claude/brand/` (logo.svg, wordmark.svg, icon.svg,
PNG-Exporte). Bis dahin Wortmarke als Text "Kaffeekumpel" in Fraunces setzen und die Stelle so bauen,
dass eine SVG-Datei später nur eingetauscht wird (`public/brand/…`).
Signatur-Moment: Beim Tippen auf "Kaffee" steigt eine weiche, warme Dampfanimation auf
(1,2 bis 1,6 s, organisch, 3 bis 5 Schwaden, leicht versetzt, Deckkraft aus/ein, dazu Haptik auf iOS).
Dezent, nicht comicartig. Mit `prefers-reduced-motion` nur kurzes Aufblenden.

## 2. Produktlogik

### 2.1 Putzbörse (Kernidee)
Lästige Aufgaben an der Maschine werden über steigende Prämien in Freitassen vergeben.
Begriffe in der UI: "Putzbörse", "Dankeschön" (nie "Lohn"), "Mach ich", "Erledigt", "Kaffeeheld".
Aufgabe (`task`): kind ∈ daily | weekly | descale | refill | custom, Titel, Intervall,
Basisprämie, Schritt, Deckel, Erhöhungstakt.
Standardaufgaben einer neuen Kasse:
| kind | Titel | Intervall | Basis | Schritt | Deckel | Takt |
|---|---|---|---|---|---|---|
| daily | Tresterbehälter und Schale leeren | 24 h | 1 | 1 | 3 | 8 h |
| weekly | Brühgruppe und Milchsystem reinigen | 168 h | 2 | 2 | 6 | 24 h |
| descale | Entkalken | 720 h | 4 | 2 | 8 | 48 h |
Zustände und Regeln (reine Funktion `computeTaskState(task, now)` mit Vitest-Tests):
1. `idle`: vor Fälligkeit (`last_done_at + interval`). Nicht hervorgehoben.
2. `open`: fällig. Prämie = Basis, erhöht sich je vollem Takt seit Fälligkeit um Schritt, höchstens Deckel.
   `next_raise_at` wird ausgegeben, solange der Deckel nicht erreicht ist.
3. `claimed`: Jemand hat "Mach ich" gedrückt. Reservierung 2 Stunden, Prämie beim Reservieren
   eingefroren. Läuft sie ab, wieder `open` (Prämie nach normaler Formel).
4. `assigned` (Pflichtrunde): Ist der Deckel erreicht UND ein weiterer voller Takt vergangen, fällt die
   Prämie auf die BASIS zurück und die Aufgabe wird der aktiven Person mit dem niedrigsten
   Putzkonto zugeteilt (Summe erledigter Aufgaben der letzten 90 Tage; Gleichstand: wer am längsten
   nicht geputzt hat, dann frühestes Beitrittsdatum). Jede Person darf weiterhin erledigen und erhält
   dann die Basisprämie. Sinn: Abwarten lohnt sich nicht.
5. Erledigen: erzeugt ein Event (`cleaning` für daily/weekly/descale/custom, `refill` für refill)
   mit `task_id` und `reward_cents = Prämie_in_Tassen × coffee_price_cents` (0, wenn die Person
   "Der Kasse schenken" wählt). Danach `last_done_at = now`, Reservierung/Zuteilung gelöscht.
   Schutz gegen Doppelklick: dieselbe Aufgabe kann höchstens einmal je 10 Minuten erledigt werden;
   wer reserviert hat, erledigt; andere können eine fremde Reservierung nicht überspringen.
6. Abrechnung: `reward_cents` wird der Person gutgeschrieben wie ein Einkauf (die Kasse bezahlt).
   `calculateBalances` entsprechend erweitern, bestehende Tests müssen grün bleiben, neue Tests dazu.
7. Schalter `groups.bounty_enabled`: neue Kassen `true`; bestehende Kassen `false`, bis ein Admin
   die Putzbörse in den Einstellungen einschaltet (dann werden die Standardaufgaben angelegt).
   Ist die Putzbörse aus, bleibt die bisherige "Wer ist dran?"-Rotation unverändert.

### 2.2 NFC und QR
- Jeder Aufsteller/Sticker trägt eine feste Adresse `https://kaffeekumpel.eu/n/<code>`
  (code: 8 Zeichen Crockford-Base32, ohne I L O U, Großbuchstaben).
- Tabelle `tags (code pk, group_id null, batch, created_at, claimed_at, claimed_by_member_id)`.
- `GET /n/<code>` (Web):
  - Code unbekannt: freundliche Seite "Dieses Schild kennen wir nicht" mit Link zur Startseite.
  - Code frei: Seite "Schild einrichten". Liegt ein Session-Cookie für eine oder mehrere Kassen vor:
    Kasse wählen und verbinden (nur Admin dieser Kasse). Sonst: "Neue Kasse anlegen" (führt durch
    /new und verbindet danach) oder "Ich habe schon eine Kasse" (Kürzel eingeben).
  - Code verbunden: Weiterleitung auf `/g/<slug>?tap=1`. Mit `tap=1` erscheint sofort groß
    "Kaffee eintragen" (ein Tipp). Ohne Session: Join-Seite der Kasse, danach zurück zu `tap=1`.
- Universal Links: `apple-app-site-association` erhält zusätzlich den Pfad `/n/*`.
- Skript `scripts/tags/generate.ts`: erzeugt N Codes, schreibt SQL-Insert und CSV (code,url) für
  den Hersteller. Keine Codes fest im Repo hinterlegen außer Testcodes in Tests.
- QR bleibt als Alternative (`/api/qr/[slug]`).

### 2.3 Live-Kaffeerunde
- `live.at_machine`: Mitglieder mit `coffee`-Event in den letzten 10 Minuten (je Person jüngstes Event).
- Banner in Kasse und App: "Anna und Tom sind gerade an der Maschine. Kommst du dazu?"
- Neuer Event-Typ `round` ("Kaffeerunde ausrufen"): eine Person ruft zur Runde, alle sehen es live.
  Höchstens eine Runde je Person je 30 Minuten. `round` ist kostenneutral und zählt in keiner Statistik.
- Web nutzt die bestehende Supabase-Realtime-Anbindung. iOS lädt im Vordergrund alle 20 s neu
  (und bei Rückkehr in den Vordergrund). Push-Mitteilungen sind NICHT Teil von 1.0.

### 2.4 Kostenrechner
Einstellungen der Kasse (nur Admin): Maschinenpreis, erwartete Lebensdauer in Tassen, Bohnenpreis je kg,
Gramm je Tasse, Milch/Pflege je Tasse. Reine Funktion `suggestCoffeePriceCents(input)` liefert den
kostendeckenden Tassenpreis (auf ganze 5 Cent aufgerundet) samt Aufschlüsselung. Der Admin übernimmt
den Vorschlag mit einem Tipp. Alles in Cents und Integer-Gramm.

### 2.5 PayPal
Im Profil: PayPal-Name hinterlegen. In der Abrechnung je Überweisung ein Button, der
`paypal.me/<handle>/<betrag>EUR` öffnet (besteht bereits; gestalten und prüfen).

### 2.6 KI (Claude API, so günstig wie möglich)
Grundsatz: Erst rechnen, dann formulieren. Statistik entsteht im Code, das Modell formuliert höchstens.
Modell: Umgebungsvariable `ANTHROPIC_MODEL`, Standard `claude-haiku-5-5`. Ohne API-Key greifen
feste Textbausteine. Namen werden vor dem Aufruf pseudonymisiert (Muster wie im bestehenden Recap).
Ergebnisse in `ai_cache (group_id, kind, day, payload jsonb)` je Kasse und Tag zwischenspeichern;
höchstens EIN Modellaufruf je Kasse und Tag für Hinweise, `max_tokens` klein (≤ 300).
- Bohnenprognose (ohne Modell): Verbrauch der letzten 14 Tage × Gramm je Tasse gegen letzten
  Bohnenkauf → "Bohnen reichen noch etwa 4 Tage".
- Kaffeerunden-Planer (ohne Modell): häufigstes 30-Minuten-Fenster je Wochentag der letzten 30 Tage
  → "Eure übliche Kaffeezeit: dienstags gegen 9:30". Button "Runde ausrufen" und Kalenderdatei (.ics).
- Tagesimpuls (ein Modellaufruf, optional): ein Satz, der die Lage der Kasse freundlich zusammenfasst.
- Pflegeplan aus Maschinenmodell (einmalig je Kasse, Modellaufruf, Zod-validiertes JSON, Werte auf
  sinnvolle Grenzen geklemmt): Admin gibt z. B. "DeLonghi Magnifica S" ein, daraus entstehen Aufgaben
  mit Intervallen. Stets mit Hinweis "Bitte mit der Anleitung des Herstellers abgleichen".
- Monatsrückblick (besteht): prüfen, dass er funktioniert; sonst ausblenden statt kaputt zeigen.

### 2.7 Affiliate (direkt eingebaut, ehrlich gekennzeichnet)
- `lib/affiliate.ts`: Katalog von Empfehlungen (Bohnen, Reinigungstabletten, Entkalker, Milchsystemreiniger).
  Partner: roastmarket über Awin (`https://www.awin1.com/cread.php?awinmid=16916&awinaffid=<AWIN_AFFILIATE_ID>&ued=<encodeURIComponent(zielurl)>`)
  und Amazon (`?tag=<AMAZON_PARTNER_TAG>`). IDs aus Umgebungsvariablen `AWIN_AFFILIATE_ID`,
  `AMAZON_PARTNER_TAG`. Fehlt eine ID, wird der Link OHNE Tracking ausgegeben und nicht als Werbung markiert.
  App-Kanal: Die API liefert der iOS-App `/r/<id>?via=app`. Amazon-Links aus der App bekommen den Tag erst,
  wenn `AMAZON_TAG_IN_APP=true` gesetzt ist (App im Amazon PartnerNet eingetragen und freigegeben).
  Vorher gehen sie ohne Tag und ohne Werbekennzeichnung raus. Awin ist davon nicht betroffen.
  Zielseiten nur als Kategorie-/Suchseiten der Händler (keine erfundenen Produkt-URLs, keine Preise).
- Ausspielung: (a) kontextbezogene Karte in der Kasse, wenn Bohnen knapp werden oder Entkalken/Reinigen
  fällig ist, (b) Seite `/g/<slug>/vorrat` "Vorrat und Pflege", (c) öffentliche Seite `/empfehlungen`.
- Pflichten: sichtbares Label "Werbelink" an jedem getrackten Link, `rel="sponsored nofollow noopener"`,
  Satz "Als Amazon-Partner verdiene ich an qualifizierten Verkäufen." auf Seiten mit Amazon-Links,
  Abschnitt in der Datenschutzerklärung. NIEMALS Prämien, Freitassen oder sonstige Anreize an einen
  Klick oder Kauf koppeln (Amazon verbietet das).
- Klickzählung über `/r/<linkId>` (Weiterleitung, Tabelle `affiliate_clicks (id, link_id, created_at)`,
  ohne Personenbezug, ohne Cookie).

## 3. API-Vertrag v1 (Web liefert, iOS konsumiert). Alle neuen Felder sind optional/additiv.
Auth wie bisher (Bearer-Token der Kasse bzw. Session-Cookie). Fehlerformat wie bisher.

`GET /api/v1/groups/{slug}` → bisheriger GroupSnapshot, zusätzlich:
```jsonc
{
  "group": { "...": "wie bisher", "bounty_enabled": true, "machine_model": "DeLonghi Magnifica S" /* oder null */ },
  "me": { "member_id": "…", "name": "…", "role": "admin" },
  "tasks": [ {
      "id": "uuid", "kind": "weekly", "title": "Brühgruppe und Milchsystem reinigen",
      "state": "idle|open|claimed|assigned",
      "due_at": "ISO", "reward_cups": 4, "reward_max_cups": 6, "reward_cents": 160,
      "next_raise_at": "ISO|null",
      "claimed_by": { "member_id": "…", "name": "…" }, "claimed_until": "ISO|null",
      "assigned_to": { "member_id": "…", "name": "…" },
      "last_done_at": "ISO|null", "last_done_by": { "member_id": "…", "name": "…" }
  } ],
  "live": { "window_minutes": 10, "at_machine": [ { "member_id": "…", "name": "…", "at": "ISO" } ],
            "round": { "called_by": { "member_id": "…", "name": "…" }, "at": "ISO" } /* oder null, gültig 15 min */ },
  "heroes": [ { "member_id": "…", "name": "…", "tasks_done_30d": 5 } ],
  "tips": [ { "id": "beans_low", "kind": "forecast|planner|care|impulse|affiliate",
              "title": "…", "body": "…", "cta_label": "…|null", "cta_url": "https://…|null", "sponsored": false } ]
}
```
Events erhalten zusätzlich `task_id: string|null`, `reward_cents: number|null`; neuer Typ `"round"`.
Clients MÜSSEN unbekannte Event-Typen und unbekannte Felder ignorieren.

Neue Endpunkte:
- `POST /api/v1/groups/{slug}/tasks/{id}/claim` → `{ "task": Task }`
- `POST /api/v1/groups/{slug}/tasks/{id}/release` → `{ "task": Task }`
- `POST /api/v1/groups/{slug}/tasks/{id}/complete` Body `{ "donate": false }` → `{ "task": Task, "reward_cups": 4, "reward_cents": 160, "event_id": "uuid" }`
- `POST /api/v1/groups/{slug}/round` → `{ "ok": true }` (429 bei Sperrfrist)
- `GET  /api/v1/tags/{code}` → `{ "status": "unknown|unclaimed|claimed", "slug": "H3K7QP|null", "group_name": "…|null" }`
- `POST /api/v1/tags/{code}/claim` Body `{ "slug": "H3K7QP" }` (nur Admin der Kasse) → `{ "ok": true, "slug": "…" }`
- `PATCH /api/v1/groups/{slug}/settings` (nur Admin) Body beliebige Teilmenge von
  `{ "bounty_enabled", "coffee_price_cents", "machine_model", "machine_price_cents", "machine_lifetime_cups",
     "beans_price_cents_per_kg", "grams_per_cup", "extras_cents_per_cup" }` → aktualisierter `group`-Block
- Bestehend bleibt: join, events (coffee/cleaning/refill/purchase), members, settlement, finalize, debts paid, profile.

## 4. Abnahmekriterien
- `npm run build` und `npx vitest run` grün. Neue Logik (Putzbörse, Preisvorschlag, Prognose, Tag-Codes) getestet.
- Kasse anlegen fühlt sich sofort an: optimistisches Feedback binnen 100 ms, keine leere Wartezeit;
  Ursache der früheren 60-Sekunden-Wartezeit suchen und beheben oder klar benennen.
- Keine sichtbaren Gedankenstriche, keine Emoji-Logos, keine toten Buttons, keine Platzhaltertexte.
- Abschlussbericht: geänderte Dateien, Migrationen (Dateinamen, in welcher Reihenfolge einzuspielen),
  neue Umgebungsvariablen, neue Abhängigkeiten, bekannte Lücken. Ehrlich: Was NICHT fertig wurde, klar nennen.
