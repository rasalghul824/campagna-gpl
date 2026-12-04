-- =====================================================================
-- Fase 5 · Registro premi
--  * Un premio non può azzerare 0 litri: protegge dal doppio tocco
--    (il primo premio azzera, il secondo troverebbe 0 litri) e dai premi
--    registrati sulla tessera sbagliata appena azzerata.
--  * Due premi sulla stessa tessera nello stesso istante: il secondo
--    aspetta il primo (blocco sulla riga della tessera) e poi viene
--    rifiutato perché trova 0 litri.
-- =====================================================================

create or replace function public.bonus_controlla()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.dato_il := now();
  new.annullato_il := null;
  new.annullato_da := null;
  new.motivo_annullamento := null;

  -- Blocca la tessera fino alla fine della transazione: i premi sulla
  -- stessa tessera vengono registrati uno alla volta.
  perform 1 from public.tessere t where t.id = new.tessera_id and t.attiva for update;
  if not found then
    raise exception 'La tessera non è attiva' using errcode = '22023';
  end if;

  select r.litri_disponibili into new.litri_al_momento
  from public.calcola_riepilogo(new.tessera_id) r;

  if coalesce(new.litri_al_momento, 0) <= 0 then
    raise exception 'Nessun litro raccolto dall''ultimo premio: premio già registrato?' using errcode = '22023';
  end if;
  return new;
end;
$$;

-- Premio registrato dall'app: inserimento + registro attività in un'unica transazione.
create function public.registra_premio(p_tessera_id bigint)
returns numeric
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_litri numeric;
begin
  if not public.e_personale() then
    raise exception 'Account non abilitato' using errcode = '42501';
  end if;

  insert into public.bonus (tessera_id) values (p_tessera_id)
  returning litri_al_momento into v_litri;

  insert into public.registro_attivita (azione, dettagli)
  values ('premio_dato', jsonb_build_object(
    'tessera_id', p_tessera_id,
    'litri', v_litri,
    'sotto_soglia', v_litri < public.soglia_litri()
  ));

  return v_litri;
end;
$$;

revoke all on function public.registra_premio(bigint) from public, anon;
grant execute on function public.registra_premio(bigint) to authenticated;
