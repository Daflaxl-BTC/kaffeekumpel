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
