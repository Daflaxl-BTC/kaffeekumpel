-- Feste Kaffeezeiten einer Kasse für das Kalenderabo.
--
-- coffee_times: Liste aus { "id": text, "weekdays": [1..7], "start_minute": 0..1435, "created_at": timestamptz }.
-- Rein additiv. Bestehende Kassen behalten die leere Liste; ihr Abo zeigt dann die übliche Kaffeezeit.

alter table public.groups
  add column if not exists coffee_times jsonb not null default '[]'::jsonb;

comment on column public.groups.coffee_times is
  'Feste Kaffeezeiten: [{id, weekdays, start_minute, created_at}], höchstens 10';
