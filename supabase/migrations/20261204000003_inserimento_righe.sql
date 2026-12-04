-- =====================================================================
-- Fase 2 · Inserimento a mano
-- Più righe della stessa tessera salvate insieme, tutto o niente:
-- se anche una sola riga è sbagliata o già registrata, non si salva nulla.
-- =====================================================================

create function public.aggiungi_rifornimenti(
  p_tessera_id bigint,
  p_righe jsonb,
  p_origine text default 'manuale'
)
returns integer
language plpgsql
-- Gira con i permessi di chi la chiama: valgono tutte le regole RLS e i controlli.
security invoker
set search_path = ''
as $$
declare
  r jsonb;
  n integer := 0;
begin
  if not public.e_personale() then
    raise exception 'Account non abilitato' using errcode = '42501';
  end if;

  if jsonb_typeof(p_righe) is distinct from 'array'
     or jsonb_array_length(p_righe) not between 1 and 30 then
    raise exception 'Da 1 a 30 righe per volta' using errcode = '22023';
  end if;

  for r in select value from jsonb_array_elements(p_righe) loop
    insert into public.rifornimenti (tessera_id, foglio, riga, data, litri, origine)
    values (
      p_tessera_id,
      coalesce((r ->> 'foglio')::smallint, 1),
      (r ->> 'riga')::smallint,
      (r ->> 'data')::date,
      (r ->> 'litri')::numeric,
      p_origine
    );
    n := n + 1;
  end loop;

  insert into public.registro_attivita (azione, dettagli)
  values ('aggiungi_righe', jsonb_build_object('tessera_id', p_tessera_id, 'righe', n, 'origine', p_origine));

  return n;
end;
$$;

revoke all on function public.aggiungi_rifornimenti(bigint, jsonb, text) from public, anon;
grant execute on function public.aggiungi_rifornimenti(bigint, jsonb, text) to authenticated;
