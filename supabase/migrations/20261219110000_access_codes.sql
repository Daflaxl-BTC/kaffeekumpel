-- Kaffeekumpel 1.0 · Anmeldung für bestehende Mitglieder
--
-- Bisher genügte das Kürzel, um sich als beliebiges Mitglied auszugeben.
-- Ab jetzt braucht der Wiedereinstieg auf einem neuen Gerät einen sechsstelligen
-- Code: per E-Mail an die hinterlegte Adresse oder von der Verwaltung erzeugt.
-- Nur additive Änderungen.

-- 1) Kassen können den Wiedereinstieg bewusst offen lassen ----------------------
alter table public.groups
  add column if not exists open_join boolean not null default false;

comment on column public.groups.open_join is
  'true: Wer das Kürzel kennt, darf sich ohne Code als bestehendes Mitglied anmelden (altes Verhalten).';

-- 2) Zugangscodes: nur als Prüfsumme, einmal verwendbar, kurz gültig ------------
create table if not exists public.access_codes (
  id         uuid        primary key default gen_random_uuid(),
  group_id   uuid        not null references public.groups(id) on delete cascade,
  member_id  uuid        not null references public.members(id) on delete cascade,
  code_hash  text        not null check (length(code_hash) = 64),
  via        text        not null check (via in ('email', 'admin')),
  created_by uuid        references public.members(id) on delete set null,
  attempts   integer     not null default 0 check (attempts >= 0),
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists access_codes_member_idx on public.access_codes (member_id, created_at desc);

alter table public.access_codes enable row level security;
revoke all on public.access_codes from anon, authenticated;
drop policy if exists "deny all to client roles" on public.access_codes;
create policy "deny all to client roles" on public.access_codes
  for all to anon, authenticated
  using (false) with check (false);

comment on table public.access_codes is
  'Einmalcodes für den Wiedereinstieg bestehender Mitglieder. Nur Prüfsummen. RLS: nur service_role.';

-- 3) Einlösen in einem Schritt -------------------------------------------------
-- Antwort: 'ok' (eingelöst), 'wrong' (falsch, weitere Versuche möglich),
-- 'locked' (falsch, kein gültiger Code mehr übrig), 'none' (es gab keinen gültigen Code).
-- Ein Fehlversuch zählt auf alle gültigen Codes des Mitglieds, nach fünf ist Schluss.
create or replace function public.redeem_access_code(
  p_group_id  uuid,
  p_member_id uuid,
  p_code_hash text
) returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id     uuid;
  v_hit    integer;
  v_left   integer;
begin
  perform 1
    from access_codes
   where group_id = p_group_id and member_id = p_member_id
     and used_at is null and expires_at > now() and attempts < 5
     for update;

  select id into v_id
    from access_codes
   where group_id = p_group_id and member_id = p_member_id
     and used_at is null and expires_at > now() and attempts < 5
     and code_hash = p_code_hash
   order by created_at desc
   limit 1;

  if v_id is not null then
    update access_codes set used_at = now() where id = v_id;
    return 'ok';
  end if;

  update access_codes
     set attempts = attempts + 1
   where group_id = p_group_id and member_id = p_member_id
     and used_at is null and expires_at > now() and attempts < 5;
  get diagnostics v_hit = row_count;
  if v_hit = 0 then
    return 'none';
  end if;

  select count(*) into v_left
    from access_codes
   where group_id = p_group_id and member_id = p_member_id
     and used_at is null and expires_at > now() and attempts < 5;
  if v_left = 0 then
    return 'locked';
  end if;
  return 'wrong';
end;
$$;

revoke all on function public.redeem_access_code(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.redeem_access_code(uuid, uuid, text) to service_role;
