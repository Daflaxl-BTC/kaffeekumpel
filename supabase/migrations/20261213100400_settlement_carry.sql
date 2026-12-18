-- Kassenbestand: Was nach einer Abrechnung nicht ausgeglichen ist, geht als
-- Übertrag in den nächsten Zeitraum, statt jemandem geschenkt oder abgezogen zu werden.
--
-- carry: Liste aus { "member_id": uuid, "cents": integer, "kind": "kasse" | "personal" }.
--   kasse    (cents < 0): Die Person verwahrt Geld der Kasse.
--   personal (cents <> 0): persönliches Guthaben oder offene Schuld aus dem Abschluss.
--
-- Rein additiv. Alte Abrechnungen behalten die leere Liste.

alter table public.settlements
  add column if not exists carry jsonb not null default '[]'::jsonb;

comment on column public.settlements.carry is
  'Übertrag in den nächsten Zeitraum: [{member_id, cents, kind}], kind = kasse | personal';
