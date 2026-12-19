-- Abschluss der Abrechnung: einmal und ganz oder gar nicht.
--
-- Bisher schrieb die Anwendung erst die Abrechnung und danach die Überweisungen.
-- Zwei gleichzeitige Abschlüsse konnten so dieselben Überweisungen doppelt anlegen,
-- und ein Fehler beim zweiten Schritt ließ einen geschlossenen Zeitraum ohne
-- Überweisungen zurück.
--
-- 1) Je Kasse beginnt nur eine Abrechnung an einem Zeitpunkt. Der zweite
--    gleichzeitige Abschluss scheitert am eindeutigen Index.
-- 2) finalize_settlement schreibt Abrechnung und Überweisungen in einer Transaktion.
--
-- Rein additiv. Vor dem Einspielen prüfen, dass es keine Dubletten gibt:
--   select group_id, covered_from, count(*) from public.settlements
--   group by 1, 2 having count(*) > 1;

create unique index if not exists settlements_group_period_uniq
  on public.settlements (group_id, covered_from);

create or replace function public.finalize_settlement(
  p_group_id      uuid,
  p_finalized_by  uuid,
  p_covered_from  timestamptz,
  p_covered_to    timestamptz,
  p_carry         jsonb,
  p_transfers     jsonb
) returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
begin
  if p_transfers is null or jsonb_typeof(p_transfers) <> 'array' or jsonb_array_length(p_transfers) = 0 then
    raise exception 'finalize_settlement: keine Überweisungen' using errcode = '22023';
  end if;

  insert into public.settlements (group_id, finalized_by_id, covered_from, covered_to, carry)
  values (p_group_id, p_finalized_by, p_covered_from, p_covered_to, coalesce(p_carry, '[]'::jsonb))
  returning id into v_id;

  insert into public.debts (settlement_id, from_member_id, to_member_id, amount_cents)
  select v_id,
         (t ->> 'from_member_id')::uuid,
         (t ->> 'to_member_id')::uuid,
         (t ->> 'amount_cents')::integer
  from jsonb_array_elements(p_transfers) as t;

  return v_id;
end;
$$;

comment on function public.finalize_settlement(uuid, uuid, timestamptz, timestamptz, jsonb, jsonb) is
  'Schreibt eine Abrechnung samt Überweisungen in einer Transaktion. Nur service_role.';

revoke all on function public.finalize_settlement(uuid, uuid, timestamptz, timestamptz, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.finalize_settlement(uuid, uuid, timestamptz, timestamptz, jsonb, jsonb)
  to service_role;
