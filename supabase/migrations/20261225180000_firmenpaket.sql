-- Firmenpaket: Büro-Modus, geschlossener Beitritt, Geräte abmelden, Protokoll.
--
-- Neue Spalten mit Vorgabewerten, eine neue Tabelle und eine strengere Leseregel für den
-- Live-Kanal. Es wird nichts gelöscht; bestehende Kassen verhalten sich genau wie vorher. Der Code läuft auch ohne diese
-- Migration weiter; die neuen Schalter melden dann „gerade nicht verfügbar“.

-- 1) Büro-Modus und geschlossener Beitritt --------------------------------------
alter table public.groups
  add column if not exists office_mode boolean not null default false;
alter table public.groups
  add column if not exists joins_open boolean not null default true;

comment on column public.groups.office_mode is
  'Büro-Modus: Niemand sieht, wann oder wie viel andere trinken. Der Live-Kanal meldet nur Kaffeerunden, kein Sprachmodell.';
comment on column public.groups.joins_open is
  'false: Neue Mitglieder legt nur die Verwaltung an. Das Kürzel allein genügt nicht zum Beitritt.';

-- 2) Geräte abmelden ------------------------------------------------------------
-- Jede Anmeldung trägt den Stand dieser Zahl. Wird sie erhöht, sind alle früher
-- ausgestellten Cookies und App-Anmeldungen dieses Mitglieds sofort ungültig.
alter table public.members
  add column if not exists session_version integer not null default 0;

comment on column public.members.session_version is
  'Gilt eine Anmeldung noch? Nur, wenn sie dieselbe Zahl trägt. Erhöhen meldet alle Geräte ab.';

-- 3) Protokoll der Verwaltung ---------------------------------------------------
-- Wer hat wann was geändert. Nur Kennungen, keine Namen und keine Beträge einzelner
-- Personen: Verlässt jemand die Kasse, verschwindet der Name damit auch hier.
create table if not exists public.audit_log (
  id               uuid        primary key default gen_random_uuid(),
  group_id         uuid        not null references public.groups(id) on delete cascade,
  actor_member_id  uuid        references public.members(id) on delete set null,
  target_member_id uuid        references public.members(id) on delete set null,
  action           text        not null check (action ~ '^[a-z_]{3,40}$'),
  details          jsonb       not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  created_at       timestamptz not null default now()
);
create index if not exists audit_log_group_time_idx on public.audit_log (group_id, created_at desc);

alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
drop policy if exists "deny all to client roles" on public.audit_log;
create policy "deny all to client roles" on public.audit_log
  for all to anon, authenticated
  using (false) with check (false);

comment on table public.audit_log is
  'Protokoll der Verwaltung je Kasse, für alle Mitglieder einsehbar. 12 Monate. RLS: nur service_role.';

-- 4) Live-Kanal auch in der Datenbank an den Büro-Modus binden ------------------
-- Der Live-Kanal liest public.events mit einem Token, das eine Stunde gilt. Bisher
-- prüfte die Regel nur, zu welcher Kasse das Token gehört. Jetzt zählt der Zustand in
-- diesem Moment: Wer nicht mehr dabei ist, bekommt sofort nichts mehr, nicht erst nach
-- einer Stunde. Im Büro-Modus kommen nur ausgerufene Kaffeerunden an: Wer ruft, will
-- gehört werden. Kaffees, Einkäufe und Putzdienste anderer bleiben in der Datenbank.
--
-- Die Funktion liegt in einem eigenen Schema, das die Datenschnittstelle nicht anbietet.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create or replace function private.live_allowed(p_group_id uuid, p_member_id text, p_event_type text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.groups g
      join public.members m on m.group_id = g.id
     where g.id = p_group_id
       and (g.office_mode = false or p_event_type = 'round')
       and m.active
       and m.id::text = p_member_id
  );
$$;
revoke all on function private.live_allowed(uuid, text, text) from public, anon;
grant execute on function private.live_allowed(uuid, text, text) to authenticated, service_role;

drop policy if exists "events scoped by jwt group_ids" on public.events;
create policy "events scoped by jwt group_ids"
  on public.events
  for select
  to authenticated
  using (
    group_id::text = any(
      array(
        select jsonb_array_elements_text(
          coalesce(
            (select auth.jwt()) -> 'app_metadata' -> 'group_ids',
            '[]'::jsonb
          )
        )
      )
    )
    and private.live_allowed(group_id, (select auth.jwt()) ->> 'sub', type::text)
  );
