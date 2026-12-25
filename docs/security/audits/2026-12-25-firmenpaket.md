# Sicherheitsdurchsicht zum Firmenpaket (25.12.2026)

**Umfang:** Website, `/api/v1`, Datenbankregeln, Abhängigkeiten, Git-Verlauf.
**Geprüft gegen:** lokale PostgreSQL 16 mit allen Migrationen und eine Nachbildung der Datenschnittstelle, nicht gegen die Produktion.

## Befunde und Maßnahmen

| Nr. | Befund | Maßnahme |
|-----|--------|----------|
| F1 | Anmeldungen ließen sich nicht zurückrufen. Ein verlorenes Handy blieb bis zu 400 Tage angemeldet. | `members.session_version` steckt in jedem Token; der Server vergleicht bei jedem Zugriff. Abmelden durch das Mitglied oder die Verwaltung. |
| F2 | Das Token des Live-Kanals galt eine Stunde weiter, auch nach dem Entfernen eines Mitglieds. | Die Leseregel auf `events` prüft den Zustand im Moment des Lesens (`private.live_allowed`). |
| F3 | Jedes Mitglied sah, wer wann Kaffee trinkt. Im Betrieb ist das ein Thema für den Betriebsrat (§ 87 Abs. 1 Nr. 6 BetrVG). | Büro-Modus, gefiltert auf dem Server (`lib/office-mode.ts`). Über den Live-Kanal kommen dann nur ausgerufene Kaffeerunden (`private.live_allowed`). |
| F4 | Wer den QR-Code fotografiert, konnte jederzeit beitreten. | Beitritt lässt sich schließen; die Verwaltung legt Mitglieder an. Dazu höchstens 60 neue Mitglieder je Kasse und Stunde. |
| F5 | Änderungen der Verwaltung waren nicht nachvollziehbar. | `audit_log`, für alle Mitglieder lesbar, zwölf Monate. |
| F6 | Die Schnittstelle las beliebig große Anfragen, bevor sie die Anmeldung prüfte. | Grenze 32 KB (`readJson`), gemessen am tatsächlichen Körper. |
| F7 | Die Inhaltsregeln (CSP) schränkten Skriptquellen nicht ein. | Nur noch eigene Quellen, dazu HSTS mit Unterdomains und COOP. `unsafe-inline` bleibt, weil Next.js Startdaten inline ausliefert. |

## Abhängigkeiten (`npm audit --omit=dev`)

- `postcss` innerhalb von Next.js auf 8.5.35 angehoben (`overrides`).
- `zod` 3.25: Meldung zu übergroßen Listen. Die einzige Liste der Schnittstelle (Kaffeezeiten) ist durch F6 auf 32 KB begrenzt. Der Wechsel auf zod 4 bricht Schemas und steht noch aus.
- `puppeteer-core` 23 samt `basic-ftp`, `extract-zip`, `proxy-agent`: betrifft Herunterladen und Entpacken von Browsern. Wir starten nur ein mitgeliefertes Chromium und laden nichts nach. Der Wechsel auf 26 steht noch aus.

## Git-Verlauf

94 Commits nach Schlüsselmustern durchsucht (Supabase, Anthropic, Resend, GitHub, AWS, private Schlüssel): keine Treffer außer Platzhaltern in `.env.example` und Testwerten.

## Bewusst offen

- Der Zeitpunkt jedes Kaffees bleibt gespeichert, auch im Büro-Modus. Ohne ihn gäbe es keine Zeiträume in der Abrechnung.
- Bremsen je IP-Adresse übernimmt die Firewall von Vercel, nicht der Code.
