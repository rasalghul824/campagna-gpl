-- =====================================================================
-- Regola del premio: a 500 litri il cliente riceve 5 € e il conteggio
-- riparte da zero (decisione del titolare, 4 dicembre 2026).
-- I litri oltre i 500 NON passano al giro successivo.
--
-- Ogni bonus "consuma" i litri disponibili nel momento in cui viene dato
-- (colonna litri_al_momento, calcolata dal database). Quindi:
--   litri_disponibili = litri delle righe valide − litri consumati dai bonus validi
-- Stessa logica di src/lib/dominio/saldo.ts (un test verifica che coincidano).
-- =====================================================================

-- La vista e la funzione cambiano colonne: si ricreano.
drop view public.riepilogo_tessere;
drop function public.calcola_riepilogo(bigint);

create function public.calcola_riepilogo(p_tessera_id bigint)
returns table (
  tessera_id bigint,
  litri_totali numeric,
  bonus_dati integer,
  litri_disponibili numeric,
  litri_mancanti numeric,
  diritto_bonus boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  with t as (
    select
      coalesce((select sum(r.litri) from public.rifornimenti r
                where r.tessera_id = p_tessera_id and r.annullato_il is null), 0) as litri,
      coalesce((select sum(b.litri_al_momento) from public.bonus b
                where b.tessera_id = p_tessera_id and b.annullato_il is null), 0) as consumati,
      (select count(*)::integer from public.bonus b
       where b.tessera_id = p_tessera_id and b.annullato_il is null) as dati
  ),
  d as (
    select t.litri, t.dati, greatest(t.litri - t.consumati, 0) as disponibili from t
  )
  select
    p_tessera_id,
    d.litri,
    d.dati,
    d.disponibili,
    greatest(public.soglia_litri() - d.disponibili, 0),
    d.disponibili >= public.soglia_litri()
  from d
$$;

revoke all on function public.calcola_riepilogo(bigint) from public, anon;
grant execute on function public.calcola_riepilogo(bigint) to authenticated;

create view public.riepilogo_tessere
with (security_invoker = true)
as
select t.id, t.targa, t.numero, t.attiva, t.creata_il, r.litri_totali, r.bonus_dati,
       r.litri_disponibili, r.litri_mancanti, r.diritto_bonus
from public.tessere t
cross join lateral public.calcola_riepilogo(t.id) r;

revoke all on public.riepilogo_tessere from anon, authenticated;
grant select on public.riepilogo_tessere to authenticated;

-- Il trigger dei bonus (bonus_controlla) legge calcola_riepilogo(...).litri_disponibili:
-- la colonna esiste ancora con lo stesso nome, quindi continua a funzionare e ora
-- registra in litri_al_momento proprio i litri che il bonus azzera.
