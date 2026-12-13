-- =============================================================================
-- Kaffeekumpel 1.0 · alle Relaunch-Migrationen in EINER Datei
-- Für den Supabase-SQL-Editor. Stand 2026-12-13.
--
-- Erzeugt aus supabase/migrations/20261213100000 … 20261213100300 (gleiche
-- Reihenfolge, gleicher Inhalt). Bei Änderungen dort diese Datei neu erzeugen.
--
-- Eigenschaften:
--   * Nur additiv: neue Tabellen, neue Spalten mit Default/NULL, ein neuer Enum-Wert.
--     Es wird nichts gelöscht, nichts umbenannt, keine bestehende Zeile geändert.
--   * Idempotent: mehrfaches Ausführen ist gefahrlos (if not exists / drop policy if exists).
--   * Bestehende Kassen behalten ihr Verhalten: bounty_enabled = false.
--
-- REIHENFOLGE
--   1. BLOCK A markieren und ALLEIN ausführen (Run).
--   2. Danach BLOCK B markieren und ausführen.
--   Grund: Postgres kann einen neuen Enum-Wert erst nach dem Commit der
--   Transaktion verwenden, in der er angelegt wurde.
--   3. Danach erst den neuen Code deployen.
--   4. Optional prüfen: BLOCK C (nur lesend).
-- =============================================================================


-- #############################################################################
-- BLOCK A  ·  ZUERST und FÜR SICH ALLEIN ausführen
-- (Migration 20261213100000_event_type_round)
-- #############################################################################

alter type public.event_type add value if not exists 'round';


-- #############################################################################
-- BLOCK B  ·  danach ausführen
-- (Migrationen 20261213100100_putzboerse, 20261213100200_tags,
--  20261213100300_ai_cache_affiliate_clicks)
-- #############################################################################

-- ---------- 20261213100100_putzboerse.sql ----------
-- Kaffeekumpel 1.0 · Putzbörse, Kostenrechner, Maschinenmodell
--
-- Nur additive Änderungen: neue Tabelle, neue Spalten mit Default bzw. NULL.
-- Bestehende Kassen behalten ihr Verhalten (bounty_enabled = false).

-- 1) Schalter und Kostenrechner an der Kasse -------------------------------
alter table public.groups
  add column if not exists bounty_enabled           boolean not null default false,
  add column if not exists machine_model            text,
  add column if not exists machine_price_cents      integer,
  add column if not exists machine_lifetime_cups    integer,
  add column if not exists beans_price_cents_per_kg integer,
  add column if not exists grams_per_cup            integer,
  add column if not exists extras_cents_per_cup     integer;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'groups_machine_model_len') then
    alter table public.groups add constraint groups_machine_model_len
      check (machine_model is null or length(machine_model) between 1 and 80);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'groups_machine_price_range') then
    alter table public.groups add constraint groups_machine_price_range
      check (machine_price_cents is null or machine_price_cents between 0 and 5000000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'groups_machine_lifetime_range') then
    alter table public.groups add constraint groups_machine_lifetime_range
      check (machine_lifetime_cups is null or machine_lifetime_cups between 1 and 1000000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'groups_beans_price_range') then
    alter table public.groups add constraint groups_beans_price_range
      check (beans_price_cents_per_kg is null or beans_price_cents_per_kg between 0 and 100000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'groups_grams_per_cup_range') then
    alter table public.groups add constraint groups_grams_per_cup_range
      check (grams_per_cup is null or grams_per_cup between 1 and 50);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'groups_extras_range') then
    alter table public.groups add constraint groups_extras_range
      check (extras_cents_per_cup is null or extras_cents_per_cup between 0 and 1000);
  end if;
end $$;

-- 2) Aufgaben der Putzbörse --------------------------------------------------
create table if not exists public.tasks (
  id                     uuid        primary key default gen_random_uuid(),
  group_id               uuid        not null references public.groups(id) on delete cascade,
  kind                   text        not null check (kind in ('daily','weekly','descale','refill','custom')),
  title                  text        not null check (length(title) between 1 and 80),
  interval_hours         integer     not null check (interval_hours between 1 and 8760),
  base_cups              integer     not null check (base_cups between 0 and 50),
  step_cups              integer     not null check (step_cups between 0 and 50),
  max_cups               integer     not null check (max_cups between 0 and 50),
  raise_every_hours      integer     not null check (raise_every_hours between 1 and 720),
  active                 boolean     not null default true,
  last_done_at           timestamptz,
  last_done_by_member_id uuid        references public.members(id) on delete set null,
  claimed_by_member_id   uuid        references public.members(id) on delete set null,
  claimed_at             timestamptz,
  claimed_until          timestamptz,
  claimed_reward_cups    integer     check (claimed_reward_cups is null or claimed_reward_cups between 0 and 50),
  created_at             timestamptz not null default now(),
  check (max_cups >= base_cups),
  -- Titel je Kasse eindeutig: macht das Anlegen der Standardaufgaben idempotent.
  unique (group_id, title)
);
create index if not exists tasks_group_idx on public.tasks (group_id);
create index if not exists tasks_last_done_by_idx on public.tasks (last_done_by_member_id);
create index if not exists tasks_claimed_by_idx on public.tasks (claimed_by_member_id);

-- 3) Events: Bezug zur Aufgabe und Dankeschön in Cents ------------------------
alter table public.events
  add column if not exists task_id      uuid references public.tasks(id) on delete set null,
  add column if not exists reward_cents integer;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'events_reward_cents_nonneg') then
    alter table public.events add constraint events_reward_cents_nonneg
      check (reward_cents is null or reward_cents >= 0);
  end if;
end $$;
create index if not exists events_task_idx on public.events (task_id) where task_id is not null;

-- 4) RLS: Client-Rollen gesperrt, Zugriff nur über service_role (Server) -------
alter table public.tasks enable row level security;
revoke all on public.tasks from anon, authenticated;
drop policy if exists "deny all to client roles" on public.tasks;
create policy "deny all to client roles" on public.tasks
  for all to anon, authenticated
  using (false) with check (false);

comment on table public.tasks is
  'Putzbörse. RLS: Client-Rollen gesperrt, Zugriff ausschließlich über service_role (Server).';

-- ---------- 20261213100200_tags.sql ----------
-- Kaffeekumpel 1.0 · NFC-/QR-Schilder mit fester Adresse /n/<code>
--
-- code: 8 Zeichen Crockford-Base32 (ohne I, L, O, U), Großbuchstaben.
-- group_id NULL = Schild ist noch frei.

create table if not exists public.tags (
  code                 text        primary key check (code ~ '^[0-9A-HJKMNP-TV-Z]{8}$'),
  group_id             uuid        references public.groups(id) on delete set null,
  batch                text        check (batch is null or length(batch) between 1 and 60),
  created_at           timestamptz not null default now(),
  claimed_at           timestamptz,
  claimed_by_member_id uuid        references public.members(id) on delete set null
);
create index if not exists tags_group_idx on public.tags (group_id) where group_id is not null;
create index if not exists tags_claimed_by_idx on public.tags (claimed_by_member_id) where claimed_by_member_id is not null;

alter table public.tags enable row level security;
revoke all on public.tags from anon, authenticated;
drop policy if exists "deny all to client roles" on public.tags;
create policy "deny all to client roles" on public.tags
  for all to anon, authenticated
  using (false) with check (false);

comment on table public.tags is
  'NFC-/QR-Schilder. RLS: Client-Rollen gesperrt, Zugriff ausschließlich über service_role (Server).';

-- ---------- 20261213100300_ai_cache_affiliate_clicks.sql ----------
-- Kaffeekumpel 1.0 · KI-Zwischenspeicher und Klickzählung für Empfehlungen

-- 1) ai_cache: höchstens ein Eintrag je Kasse, Art und Tag ---------------------
create table if not exists public.ai_cache (
  group_id   uuid        not null references public.groups(id) on delete cascade,
  kind       text        not null check (length(kind) between 1 and 40),
  day        date        not null,
  payload    jsonb       not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (group_id, kind, day)
);

alter table public.ai_cache enable row level security;
revoke all on public.ai_cache from anon, authenticated;
drop policy if exists "deny all to client roles" on public.ai_cache;
create policy "deny all to client roles" on public.ai_cache
  for all to anon, authenticated
  using (false) with check (false);

comment on table public.ai_cache is
  'Zwischenspeicher für KI-Texte je Kasse und Tag. RLS: nur service_role.';

-- 2) affiliate_clicks: reine Zählung, kein Personenbezug -----------------------
-- Bewusst ohne group_id, member_id, IP-Adresse oder User-Agent.
create table if not exists public.affiliate_clicks (
  id         bigint      generated always as identity primary key,
  link_id    text        not null check (length(link_id) between 1 and 60),
  created_at timestamptz not null default now()
);
create index if not exists affiliate_clicks_link_idx on public.affiliate_clicks (link_id, created_at desc);

alter table public.affiliate_clicks enable row level security;
revoke all on public.affiliate_clicks from anon, authenticated;
drop policy if exists "deny all to client roles" on public.affiliate_clicks;
create policy "deny all to client roles" on public.affiliate_clicks
  for all to anon, authenticated
  using (false) with check (false);

comment on table public.affiliate_clicks is
  'Klickzählung für Empfehlungslinks, ohne Personenbezug. RLS: nur service_role.';


-- #############################################################################
-- BLOCK C  ·  optional, nur lesend: Kontrolle nach dem Einspielen
-- #############################################################################
-- Erwartet: round ist dabei; vier neue Tabellen mit rowsecurity = true;
-- bounty_enabled bei allen bestehenden Kassen false.

select enumlabel from pg_enum e join pg_type t on t.oid = e.enumtypid
 where t.typname = 'event_type' order by e.enumsortorder;

select tablename, rowsecurity from pg_tables
 where schemaname = 'public' and tablename in ('tasks','tags','ai_cache','affiliate_clicks')
 order by tablename;

select count(*) as kassen, count(*) filter (where bounty_enabled) as mit_putzboerse from public.groups;
