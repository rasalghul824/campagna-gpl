-- =====================================================================
-- Fase 1 · Dati e calcolo litri
-- Tessere (una per targa), rifornimenti (righe della tessera), bonus dati.
--
-- Principi:
--  * Lo legge e lo scrive solo il personale attivo (titolare e dipendenti).
--  * Niente si cancella e niente si riscrive: un errore si corregge
--    annullando la riga (solo il titolare, con motivo) e inserendola giusta.
--  * Il saldo non è salvato da nessuna parte: si ricalcola sempre dalle
--    righe valide, così non può "andare fuori sincrono".
-- =====================================================================

-- ---------- Regole della campagna ------------------------------------
-- Stessi valori di src/lib/dominio/regole.ts (un test verifica che coincidano).
create function public.soglia_litri() returns numeric
language sql immutable as $$ select 600::numeric $$;

create function public.litri_massimi_riga() returns numeric
language sql immutable as $$ select 150::numeric $$;

-- Personale attivo = ha un profilo attivo (titolare o dipendente).
create function public.e_personale()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.ruolo_corrente() is not null
$$;

revoke all on function public.e_personale() from public, anon;
grant execute on function public.e_personale() to authenticated;

-- Oggi, secondo l'orario italiano (il server Supabase è in UTC).
create function public.oggi_italia() returns date
language sql stable as $$ select (now() at time zone 'Europe/Rome')::date $$;

-- ---------- Tessere --------------------------------------------------
create table public.tessere (
  id          bigint generated always as identity primary key,
  -- Targa normalizzata: maiuscole, senza spazi né trattini (es. AB123CD).
  targa       text not null unique check (targa ~ '^[A-Z0-9]{4,10}$'),
  -- Numero prestampato sulla tessera di carta (facoltativo).
  numero      integer unique check (numero > 0),
  nota        text check (char_length(nota) <= 200),
  attiva      boolean not null default true,
  creata_da   uuid not null default auth.uid() references auth.users (id),
  creata_il   timestamptz not null default now()
);

comment on table public.tessere is 'Una tessera per targa. Il cliente non può accumulare litri su targhe diverse.';

-- ---------- Rifornimenti ---------------------------------------------
create table public.rifornimenti (
  id             bigint generated always as identity primary key,
  tessera_id     bigint not null references public.tessere (id),
  -- Foglio della tessera (1 il primo, 2 quando se ne consegna uno nuovo) e riga stampata.
  foglio         smallint not null default 1 check (foglio between 1 and 50),
  riga           smallint not null check (riga between 1 and 100),
  data           date not null,
  litri          numeric(6, 2) not null
                 check (litri > 0 and litri <= public.litri_massimi_riga()),
  origine        text not null default 'manuale' check (origine in ('manuale', 'foto')),
  inserito_da    uuid not null default auth.uid() references auth.users (id),
  inserito_il    timestamptz not null default now(),
  -- Annullamento (solo titolare, con motivo). Una riga annullata non conta nel saldo.
  annullato_il   timestamptz,
  annullato_da   uuid references auth.users (id),
  motivo_annullamento text check (char_length(btrim(motivo_annullamento)) between 3 and 200),
  constraint rifornimenti_annullamento_completo check (
    (annullato_il is null and annullato_da is null and motivo_annullamento is null)
    or (annullato_il is not null and annullato_da is not null and motivo_annullamento is not null)
  )
);

-- La stessa riga della stessa tessera si registra una volta sola
-- (si può reinserire solo dopo aver annullato quella sbagliata).
create unique index rifornimenti_riga_unica
  on public.rifornimenti (tessera_id, foglio, riga)
  where annullato_il is null;

create index rifornimenti_tessera_idx on public.rifornimenti (tessera_id, data);

-- ---------- Bonus dati -----------------------------------------------
create table public.bonus (
  id             bigint generated always as identity primary key,
  tessera_id     bigint not null references public.tessere (id),
  dato_il        timestamptz not null default now(),
  dato_da        uuid not null default auth.uid() references auth.users (id),
  -- Litri disponibili quando il bonus è stato dato (fotografia, per controllo).
  litri_al_momento numeric(8, 2) not null default 0,
  annullato_il   timestamptz,
  annullato_da   uuid references auth.users (id),
  motivo_annullamento text check (char_length(btrim(motivo_annullamento)) between 3 and 200),
  constraint bonus_annullamento_completo check (
    (annullato_il is null and annullato_da is null and motivo_annullamento is null)
    or (annullato_il is not null and annullato_da is not null and motivo_annullamento is not null)
  )
);

create index bonus_tessera_idx on public.bonus (tessera_id, dato_il);

-- ---------- Permessi e regole RLS ------------------------------------
alter table public.tessere enable row level security;
alter table public.rifornimenti enable row level security;
alter table public.bonus enable row level security;

revoke all on public.tessere, public.rifornimenti, public.bonus from anon, authenticated;

grant select on public.tessere, public.rifornimenti, public.bonus to authenticated;
grant insert (targa, numero, nota) on public.tessere to authenticated;
grant update (numero, nota, attiva) on public.tessere to authenticated;
grant insert (tessera_id, foglio, riga, data, litri, origine) on public.rifornimenti to authenticated;
grant insert (tessera_id) on public.bonus to authenticated;

create policy tessere_lettura on public.tessere
  for select to authenticated using ((select public.e_personale()));
create policy tessere_inserimento on public.tessere
  for insert to authenticated with check ((select public.e_personale()));
create policy tessere_modifica_titolare on public.tessere
  for update to authenticated
  using ((select public.e_titolare())) with check ((select public.e_titolare()));

create policy rifornimenti_lettura on public.rifornimenti
  for select to authenticated using ((select public.e_personale()));
create policy rifornimenti_inserimento on public.rifornimenti
  for insert to authenticated
  with check ((select public.e_personale()) and inserito_da = (select auth.uid()));

create policy bonus_lettura on public.bonus
  for select to authenticated using ((select public.e_personale()));
create policy bonus_inserimento on public.bonus
  for insert to authenticated
  with check ((select public.e_personale()) and dato_da = (select auth.uid()));

-- ---------- Controlli all'inserimento --------------------------------
create function public.rifornimenti_controlla()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Data e autore li decide il database.
  new.inserito_il := now();
  new.annullato_il := null;
  new.annullato_da := null;
  new.motivo_annullamento := null;

  if new.data > public.oggi_italia() then
    raise exception 'La data del rifornimento non può essere nel futuro' using errcode = '22023';
  end if;
  if new.data < public.oggi_italia() - 366 then
    raise exception 'La data del rifornimento è troppo vecchia' using errcode = '22023';
  end if;
  if not exists (select 1 from public.tessere t where t.id = new.tessera_id and t.attiva) then
    raise exception 'La tessera non è attiva' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger rifornimenti_controlla
  before insert on public.rifornimenti
  for each row execute function public.rifornimenti_controlla();

-- I litri disponibili li calcola il database al momento del bonus.
create function public.bonus_controlla()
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
  if not exists (select 1 from public.tessere t where t.id = new.tessera_id and t.attiva) then
    raise exception 'La tessera non è attiva' using errcode = '22023';
  end if;
  select r.litri_disponibili into new.litri_al_momento
  from public.calcola_riepilogo(new.tessera_id) r;
  return new;
end;
$$;

-- ---------- Niente modifiche e niente cancellazioni ------------------
-- Sulle righe già scritte si può solo impostare l'annullamento, una volta.
create function public.solo_annullamento()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  vecchio jsonb := to_jsonb(old) - array['annullato_il', 'annullato_da', 'motivo_annullamento'];
  nuovo   jsonb := to_jsonb(new) - array['annullato_il', 'annullato_da', 'motivo_annullamento'];
begin
  if tg_op = 'DELETE' then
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

create trigger rifornimenti_solo_annullamento
  before update or delete on public.rifornimenti
  for each row execute function public.solo_annullamento();
create trigger bonus_solo_annullamento
  before update or delete on public.bonus
  for each row execute function public.solo_annullamento();

create function public.blocca_svuotamento()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Questa tabella non si può svuotare' using errcode = '42501';
end;
$$;

create trigger rifornimenti_no_svuotamento before truncate on public.rifornimenti
  for each statement execute function public.blocca_svuotamento();
create trigger bonus_no_svuotamento before truncate on public.bonus
  for each statement execute function public.blocca_svuotamento();
create trigger tessere_no_svuotamento before truncate on public.tessere
  for each statement execute function public.blocca_svuotamento();

-- Le tessere non si cancellano (si disattivano).
create function public.tessere_no_cancellazione()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Le tessere non si cancellano: si disattivano' using errcode = '42501';
end;
$$;

create trigger tessere_no_cancellazione before delete on public.tessere
  for each row execute function public.tessere_no_cancellazione();

-- La targa non cambia mai: una targa nuova è una tessera nuova.
create function public.tessere_targa_fissa()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.targa <> old.targa or new.creata_da <> old.creata_da or new.creata_il <> old.creata_il then
    raise exception 'Targa e dati di creazione non si modificano' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger tessere_targa_fissa before update on public.tessere
  for each row execute function public.tessere_targa_fissa();

create function public.tessere_imposta_data()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.creata_il := now();
  return new;
end;
$$;

create trigger tessere_imposta_data before insert on public.tessere
  for each row execute function public.tessere_imposta_data();

-- ---------- Annullamento (solo titolare) -----------------------------
create function public.annulla_rifornimento(p_id bigint, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.e_titolare() then
    raise exception 'Solo il titolare può annullare un rifornimento' using errcode = '42501';
  end if;
  update public.rifornimenti
     set annullato_il = now(), annullato_da = auth.uid(), motivo_annullamento = btrim(p_motivo)
   where id = p_id;
  if not found then
    raise exception 'Rifornimento non trovato' using errcode = 'P0002';
  end if;
  insert into public.registro_attivita (utente_id, azione, dettagli)
  values (auth.uid(), 'annulla_rifornimento', jsonb_build_object('id', p_id, 'motivo', btrim(p_motivo)));
end;
$$;

create function public.annulla_bonus(p_id bigint, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.e_titolare() then
    raise exception 'Solo il titolare può annullare un bonus' using errcode = '42501';
  end if;
  update public.bonus
     set annullato_il = now(), annullato_da = auth.uid(), motivo_annullamento = btrim(p_motivo)
   where id = p_id;
  if not found then
    raise exception 'Bonus non trovato' using errcode = 'P0002';
  end if;
  insert into public.registro_attivita (utente_id, azione, dettagli)
  values (auth.uid(), 'annulla_bonus', jsonb_build_object('id', p_id, 'motivo', btrim(p_motivo)));
end;
$$;

revoke all on function public.annulla_rifornimento(bigint, text) from public, anon;
revoke all on function public.annulla_bonus(bigint, text) from public, anon;
grant execute on function public.annulla_rifornimento(bigint, text) to authenticated;
grant execute on function public.annulla_bonus(bigint, text) to authenticated;

-- ---------- Calcolo del saldo ----------------------------------------
-- Stessa logica di src/lib/dominio/saldo.ts:
--   litri_totali       = somma delle righe valide
--   bonus_maturati     = parte intera di litri_totali / 600
--   bonus_dati         = bonus validi registrati
--   litri_disponibili  = litri_totali - 600 × bonus_dati  (può essere negativo: anomalia)
--   litri_mancanti     = quanto manca al prossimo bonus
create function public.calcola_riepilogo(p_tessera_id bigint)
returns table (
  tessera_id bigint,
  litri_totali numeric,
  bonus_maturati integer,
  bonus_dati integer,
  litri_disponibili numeric,
  litri_mancanti numeric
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
      (select count(*)::integer from public.bonus b
       where b.tessera_id = p_tessera_id and b.annullato_il is null) as dati
  )
  select
    p_tessera_id,
    t.litri,
    floor(t.litri / public.soglia_litri())::integer,
    t.dati,
    t.litri - public.soglia_litri() * t.dati,
    case
      when t.litri - public.soglia_litri() * t.dati >= public.soglia_litri() then 0
      when t.litri - public.soglia_litri() * t.dati < 0 then public.soglia_litri()
      else public.soglia_litri() - (t.litri - public.soglia_litri() * t.dati)
    end
  from t
$$;

revoke all on function public.calcola_riepilogo(bigint) from public, anon;
grant execute on function public.calcola_riepilogo(bigint) to authenticated;

create trigger bonus_controlla
  before insert on public.bonus
  for each row execute function public.bonus_controlla();

-- Vista per la ricerca: una riga per tessera con il suo riepilogo.
-- security_invoker: chi la legge passa comunque per le regole RLS.
create view public.riepilogo_tessere
with (security_invoker = true)
as
select t.id, t.targa, t.numero, t.attiva, t.creata_il, r.litri_totali, r.bonus_maturati,
       r.bonus_dati, r.litri_disponibili, r.litri_mancanti
from public.tessere t
cross join lateral public.calcola_riepilogo(t.id) r;

revoke all on public.riepilogo_tessere from anon, authenticated;
grant select on public.riepilogo_tessere to authenticated;
