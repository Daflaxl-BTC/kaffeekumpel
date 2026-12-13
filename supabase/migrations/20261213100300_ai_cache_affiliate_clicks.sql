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
