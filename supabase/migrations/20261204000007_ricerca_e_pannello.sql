-- =====================================================================
-- Fase 6 · Ricerca e pannello
-- La vista di riepilogo aggiunge la data dell'ultimo rifornimento e quella
-- dell'ultimo premio, per l'elenco clienti e l'export.
-- =====================================================================

drop view public.riepilogo_tessere;

create view public.riepilogo_tessere
with (security_invoker = true)
as
select t.id, t.targa, t.numero, t.attiva, t.creata_il, r.litri_totali, r.bonus_dati,
       r.litri_disponibili, r.litri_mancanti, r.diritto_bonus,
       (select max(f.data) from public.rifornimenti f
         where f.tessera_id = t.id and f.annullato_il is null) as ultimo_rifornimento,
       (select max(b.dato_il) from public.bonus b
         where b.tessera_id = t.id and b.annullato_il is null) as ultimo_premio
from public.tessere t
cross join lateral public.calcola_riepilogo(t.id) r;

revoke all on public.riepilogo_tessere from anon, authenticated;
grant select on public.riepilogo_tessere to authenticated;
