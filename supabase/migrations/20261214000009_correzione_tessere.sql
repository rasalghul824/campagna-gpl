-- =====================================================================
-- Correzione ed eliminazione delle tessere
-- Una tessera creata per errore (targa scritta male, doppione) si può:
--   * correggere: targa, numero e nota;
--   * eliminare: sparisce con le sue righe e i suoi premi.
--
-- Principi:
--  * Si passa SOLO da due funzioni (correggi_tessera, elimina_tessera):
--    modifiche e cancellazioni dirette restano vietate a tutti, come prima.
--  * Una tessera ancora vuota (nessuna riga e nessun premio, nemmeno
--    annullati) la può correggere o eliminare chiunque del personale:
--    è il caso del dipendente che ha appena sbagliato a scrivere la targa.
--  * Una tessera con righe o premi la corregge o la elimina solo il
--    titolare (con la verifica in due passaggi, migrazione 0008).
--  * Il motivo è obbligatorio e tutto finisce nel registro attività.
--    Di una tessera eliminata si conserva una copia completa (tessera,
--    righe, premi) nell'archivio tessere_eliminate, che nessuno può
--    modificare né cancellare.
-- =====================================================================

-- ---------- Archivio delle tessere eliminate -------------------------
create table public.tessere_eliminate (
  id            bigint generated always as identity primary key,
  tessera_id    bigint not null,
  targa         text not null,
  -- Copia completa: {"tessera": {...}, "rifornimenti": [...], "bonus": [...]}
  dati          jsonb not null check (jsonb_typeof(dati) = 'object'),
  motivo        text not null check (char_length(btrim(motivo)) between 3 and 200),
  eliminata_da  uuid not null references auth.users (id),
  eliminata_il  timestamptz not null default now()
);

comment on table public.tessere_eliminate is 'Copia delle tessere eliminate (con righe e premi). Solo aggiunte, tramite elimina_tessera.';

create index tessere_eliminate_targa_idx on public.tessere_eliminate (targa);

alter table public.tessere_eliminate enable row level security;
revoke all on public.tessere_eliminate from anon, authenticated;
grant select on public.tessere_eliminate to authenticated;

-- Solo il titolare consulta l'archivio. Nessuno scrive direttamente:
-- le righe le aggiunge soltanto elimina_tessera.
create policy tessere_eliminate_lettura_titolare on public.tessere_eliminate
  for select to authenticated using ((select public.e_titolare()));

create function public.archivio_solo_aggiunte()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'L''archivio delle tessere eliminate non si modifica né si cancella' using errcode = '42501';
end;
$$;

create trigger tessere_eliminate_no_modifiche
  before update or delete on public.tessere_eliminate
  for each row execute function public.archivio_solo_aggiunte();
create trigger tessere_eliminate_no_svuotamento
  before truncate on public.tessere_eliminate
  for each statement execute function public.archivio_solo_aggiunte();

-- ---------- I blocchi esistenti lasciano passare solo le due funzioni ----
-- Le funzioni impostano, solo per la propria transazione, quale tessera
-- stanno correggendo o eliminando. Dall'app non si può impostare: le
-- richieste passano da Supabase, che non esegue SQL libero; e comunque il
-- personale non ha il permesso di cancellare o di cambiare la targa.

create or replace function public.tessere_targa_fissa()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.creata_da <> old.creata_da or new.creata_il <> old.creata_il then
    raise exception 'Targa e dati di creazione non si modificano' using errcode = '42501';
  end if;
  if new.targa <> old.targa
     and coalesce(current_setting('campagna.correzione_tessera', true), '') <> old.id::text then
    raise exception 'Targa e dati di creazione non si modificano' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.tessere_no_cancellazione()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('campagna.eliminazione_tessera', true), '') = old.id::text then
    return old;
  end if;
  raise exception 'Le tessere non si cancellano: si disattivano' using errcode = '42501';
end;
$$;

create or replace function public.solo_annullamento()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  vecchio jsonb := to_jsonb(old) - array['annullato_il', 'annullato_da', 'motivo_annullamento'];
  nuovo   jsonb := to_jsonb(new) - array['annullato_il', 'annullato_da', 'motivo_annullamento'];
begin
  if tg_op = 'DELETE' then
    -- Unica eccezione: le righe e i premi della tessera che elimina_tessera sta eliminando.
    if coalesce(current_setting('campagna.eliminazione_tessera', true), '') = old.tessera_id::text then
      return old;
    end if;
    raise exception 'Le registrazioni non si cancellano: si annullano' using errcode = '42501';
  end if;
  if vecchio <> nuovo then
    raise exception 'Le registrazioni non si modificano: si annullano e si reinseriscono' using errcode = '42501';
  end if;
  if old.annullato_il is not null then
    raise exception 'Registrazione già annullata' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- ---------- Chi può toccare una tessera ------------------------------
-- Blocca la tessera (così nessuno aggiunge righe o premi nel frattempo)
-- e controlla i permessi. Restituisce la tessera com'era.
create function public.tessera_da_modificare(p_id bigint)
returns public.tessere
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tessere;
begin
  if not public.e_personale() then
    raise exception 'Account non abilitato' using errcode = '42501';
  end if;
  -- "for update" aspetta chi sta aggiungendo righe o premi a questa tessera.
  select * into t from public.tessere where id = p_id for update;
  if not found then
    raise exception 'Tessera non trovata' using errcode = 'P0002';
  end if;
  if not public.e_titolare()
     and (exists (select 1 from public.rifornimenti r where r.tessera_id = p_id)
          or exists (select 1 from public.bonus b where b.tessera_id = p_id)) then
    raise exception 'La tessera ha già rifornimenti o premi: può correggerla o eliminarla solo il titolare'
      using errcode = '42501';
  end if;
  return t;
end;
$$;

revoke all on function public.tessera_da_modificare(bigint) from public, anon, authenticated;

create function public.motivo_correzione(p_motivo text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  m text := btrim(regexp_replace(coalesce(p_motivo, ''), '\s+', ' ', 'g'));
begin
  if char_length(m) not between 3 and 200 then
    raise exception 'Scrivi il motivo (da 3 a 200 caratteri)' using errcode = '22023';
  end if;
  return m;
end;
$$;

revoke all on function public.motivo_correzione(text) from public, anon, authenticated;

-- ---------- Correzione -----------------------------------------------
-- Targa già normalizzata dall'app (maiuscole, senza spazi). Numero e nota:
-- null = nessuno. Restituisce la targa (nuova) della tessera.
create function public.correggi_tessera(
  p_id bigint,
  p_targa text,
  p_numero integer,
  p_nota text,
  p_motivo text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  prima public.tessere;
  dopo  public.tessere;
  m     text := public.motivo_correzione(p_motivo);
  v_nota text := nullif(btrim(coalesce(p_nota, '')), '');
begin
  prima := public.tessera_da_modificare(p_id);

  if p_targa is null or p_targa !~ '^[A-Z0-9]{4,10}$' then
    raise exception 'Targa non valida (4–10 lettere o cifre)' using errcode = '22023';
  end if;
  if p_numero is not null and p_numero <= 0 then
    raise exception 'Numero tessera non valido' using errcode = '22023';
  end if;
  if char_length(v_nota) > 200 then
    raise exception 'Nota troppo lunga (massimo 200 caratteri)' using errcode = '22023';
  end if;
  if p_targa = prima.targa and p_numero is not distinct from prima.numero
     and v_nota is not distinct from prima.nota then
    raise exception 'Nessuna modifica da salvare' using errcode = '22023';
  end if;
  if p_targa <> prima.targa and exists (select 1 from public.tessere where targa = p_targa) then
    raise exception 'La targa % ha già una sua tessera', p_targa using errcode = '23505';
  end if;
  if p_numero is not null and p_numero is distinct from prima.numero
     and exists (select 1 from public.tessere where numero = p_numero) then
    raise exception 'Il numero tessera % è già assegnato a un''altra targa', p_numero using errcode = '23505';
  end if;

  perform set_config('campagna.correzione_tessera', p_id::text, true);
  update public.tessere
     set targa = p_targa, numero = p_numero, nota = v_nota
   where id = p_id
   returning * into dopo;
  perform set_config('campagna.correzione_tessera', '', true);

  insert into public.registro_attivita (utente_id, azione, dettagli)
  values (auth.uid(), 'correggi_tessera', jsonb_build_object(
    'tessera_id', p_id,
    'targa', dopo.targa,
    'prima', jsonb_build_object('targa', prima.targa, 'numero', prima.numero, 'nota', prima.nota),
    'dopo', jsonb_build_object('targa', dopo.targa, 'numero', dopo.numero, 'nota', dopo.nota),
    'motivo', m
  ));
  return dopo.targa;
end;
$$;

revoke all on function public.correggi_tessera(bigint, text, integer, text, text) from public, anon;
grant execute on function public.correggi_tessera(bigint, text, integer, text, text) to authenticated;

-- ---------- Eliminazione ---------------------------------------------
-- Copia tutto nell'archivio, poi cancella premi, righe e tessera.
-- Restituisce l'id della copia nell'archivio.
create function public.elimina_tessera(p_id bigint, p_motivo text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  t       public.tessere;
  m       text := public.motivo_correzione(p_motivo);
  righe   jsonb;
  premi   jsonb;
  copia   bigint;
begin
  t := public.tessera_da_modificare(p_id);

  select coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]'::jsonb) into righe
    from public.rifornimenti r where r.tessera_id = p_id;
  select coalesce(jsonb_agg(to_jsonb(b) order by b.id), '[]'::jsonb) into premi
    from public.bonus b where b.tessera_id = p_id;

  insert into public.tessere_eliminate (tessera_id, targa, dati, motivo, eliminata_da)
  values (p_id, t.targa,
          jsonb_build_object('tessera', to_jsonb(t), 'rifornimenti', righe, 'bonus', premi),
          m, auth.uid())
  returning id into copia;

  perform set_config('campagna.eliminazione_tessera', p_id::text, true);
  delete from public.bonus where tessera_id = p_id;
  delete from public.rifornimenti where tessera_id = p_id;
  delete from public.tessere where id = p_id;
  perform set_config('campagna.eliminazione_tessera', '', true);

  insert into public.registro_attivita (utente_id, azione, dettagli)
  values (auth.uid(), 'elimina_tessera', jsonb_build_object(
    'tessera_id', p_id,
    'targa', t.targa,
    'numero', t.numero,
    'righe', jsonb_array_length(righe),
    'premi', jsonb_array_length(premi),
    'archivio_id', copia,
    'motivo', m
  ));
  return copia;
end;
$$;

revoke all on function public.elimina_tessera(bigint, text) from public, anon;
grant execute on function public.elimina_tessera(bigint, text) to authenticated;

-- ---------- La nota nella vista di riepilogo -------------------------
drop view public.riepilogo_tessere;

create view public.riepilogo_tessere
with (security_invoker = true)
as
select t.id, t.targa, t.numero, t.attiva, t.creata_il, r.litri_totali, r.bonus_dati,
       r.litri_disponibili, r.litri_mancanti, r.diritto_bonus,
       (select max(f.data) from public.rifornimenti f
         where f.tessera_id = t.id and f.annullato_il is null) as ultimo_rifornimento,
       (select max(b.dato_il) from public.bonus b
         where b.tessera_id = t.id and b.annullato_il is null) as ultimo_premio,
       t.nota
from public.tessere t
cross join lateral public.calcola_riepilogo(t.id) r;

revoke all on public.riepilogo_tessere from anon, authenticated;
grant select on public.riepilogo_tessere to authenticated;
