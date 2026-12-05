-- =====================================================================
-- Sicurezza · Verifica in due passaggi obbligatoria per il titolare
-- Il titolare ha i poteri del titolare (e quelli del personale) solo se
-- la sessione è stata confermata con il codice dell'app di autenticazione
-- (livello "aal2" nel token di Supabase). Con la sola password il suo
-- account non può leggere né scrivere nulla: vede solo il proprio profilo,
-- quanto basta all'app per chiedergli il codice.
-- Così una password rubata, da sola, non basta per annullare righe o premi.
-- I dipendenti non cambiano.
-- =====================================================================

create or replace function public.ruolo_corrente()
returns public.ruolo
language sql
stable
security definer
set search_path = ''
as $$
  select p.ruolo
  from public.profili p
  where p.id = auth.uid()
    and p.attivo
    and (p.ruolo <> 'titolare' or coalesce(auth.jwt() ->> 'aal', '') = 'aal2')
$$;

-- Serve solo allo script controlla-database per sapere se questa migrazione c'è.
create or replace function public.titolare_con_verifica()
returns boolean
language sql
immutable
as $$ select true $$;

revoke all on function public.titolare_con_verifica() from public, anon;
grant execute on function public.titolare_con_verifica() to authenticated, service_role;
