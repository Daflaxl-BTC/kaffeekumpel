-- Sicherheit: Kassen dürfen sich nicht aufzählen lassen.
--
-- Bisher konnten die Rollen anon und authenticated (also jeder mit dem öffentlichen
-- Schlüssel aus der Website) groups, products, settlements und debts lesen. Das galt
-- als unkritisch, weil dort keine persönlichen Angaben stehen. In groups steht aber
-- das Kürzel der Kasse, und das Kürzel ist der Zugang: Wer es kennt, kann beitreten.
-- Damit ließen sich alle Kassen auflisten.
--
-- Die Anwendung liest diese Tabellen ausschließlich serverseitig mit dem Dienstschlüssel
-- (der RLS umgeht). Der Browser braucht nur Realtime auf events, und das bleibt wie es ist.
-- Rein einschränkend, keine Datenänderung.

do $$
declare
  t text;
begin
  foreach t in array array['groups', 'products', 'settlements', 'debts'] loop
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('drop policy if exists %I on public.%I', 'public read ' || t, t);
    execute format('drop policy if exists "deny all to client roles" on public.%I', t);
    execute format(
      'create policy "deny all to client roles" on public.%I for all to anon, authenticated using (false) with check (false)', t
    );
  end loop;
end $$;

-- Die alte Sicht auf Mitgliedernamen wird vom Client nicht mehr gebraucht.
do $$
begin
  if exists (select 1 from pg_views where schemaname = 'public' and viewname = 'members_public') then
    execute 'revoke all on public.members_public from anon, authenticated';
  end if;
end $$;
