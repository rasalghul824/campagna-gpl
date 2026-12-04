-- =====================================================================
-- Soglia della campagna: 500 litri invece di 600 (decisione del titolare,
-- 4 dicembre 2026, prima dell'avvio). Stesso valore di SOGLIA_LITRI in
-- src/lib/dominio/regole.ts: un test verifica che coincidano.
--
-- La soglia entra solo nel calcolo del saldo (calcola_riepilogo), che si
-- rifà ogni volta dalle righe: non c'è nessun dato salvato da correggere.
-- =====================================================================

create or replace function public.soglia_litri() returns numeric
language sql immutable as $$ select 500::numeric $$;
