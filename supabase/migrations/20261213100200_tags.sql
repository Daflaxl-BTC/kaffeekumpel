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
