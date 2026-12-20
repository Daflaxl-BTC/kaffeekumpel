-- Storno von Buchungen, ohne etwas zu löschen.
--
-- Eine Buchung, die nicht stimmt (vertippt, doppelt, missbräuchlich), wird als
-- storniert markiert: wann und von wem. Die Zeile bleibt erhalten, damit der
-- Verlauf nachvollziehbar bleibt und der Jahresrückblick auf vollständigen Daten
-- beruht. Salden, Abrechnung und Rückblick lassen stornierte Buchungen aus.
--
-- Storniert werden kann nur im laufenden, noch nicht abgerechneten Zeitraum
-- (Prüfung in lib/api/void.ts). Abgeschlossene Abrechnungen bleiben unberührt.
--
-- Rein additiv: zwei neue, leere Spalten. Bestehende Abfragen ändern sich nicht.

alter table public.events
  add column if not exists voided_at timestamptz;

alter table public.events
  add column if not exists voided_by uuid references public.members(id) on delete set null;

comment on column public.events.voided_at is
  'Storniert am. null = gültige Buchung. Die Zeile bleibt für Verlauf und Jahresrückblick erhalten.';
comment on column public.events.voided_by is
  'Wer storniert hat (Mitglied selbst oder Verwaltung).';

-- Buchungsbremse: zählt die Buchungen eines Mitglieds der letzten Minute und des letzten Tages.
create index if not exists events_member_time_idx
  on public.events (member_id, created_at desc);
