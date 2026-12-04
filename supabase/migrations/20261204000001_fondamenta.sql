-- =====================================================================
-- Fase 0 · Fondamenta e sicurezza
-- Profili con ruolo (titolare / dipendente) e registro attività.
--
-- Principi:
--  * Nessun accesso anonimo: il ruolo "anon" non vede nessuna tabella.
--  * Ogni tabella ha le regole RLS attive: senza una regola esplicita
--    che lo permetta, l'operazione è negata.
--  * Il registro attività si può solo aggiungere: nessuno (nemmeno il
--    titolare o la chiave segreta) può modificarlo o cancellarlo.
-- =====================================================================

-- ---------- Ruoli ----------------------------------------------------
create type public.ruolo as enum ('titolare', 'dipendente');

-- ---------- Profili --------------------------------------------------
-- Un profilo per ogni account. Gli account si creano solo dallo script
-- scripts/crea-utente.ts (registrazione pubblica disattivata).
create table public.profili (
  id         uuid primary key references auth.users (id) on delete cascade,
  nome       text not null check (char_length(btrim(nome)) between 1 and 80),
  ruolo      public.ruolo not null default 'dipendente',
  attivo     boolean not null default true,
  creato_il  timestamptz not null default now()
);

comment on table public.profili is 'Utenti dell''app: titolare e dipendenti. attivo=false blocca l''accesso.';

-- Ruolo dell'utente collegato, solo se il profilo è attivo.
-- SECURITY DEFINER evita che le regole su "profili" richiamino sé stesse.
create function public.ruolo_corrente()
returns public.ruolo
language sql
stable
security definer
set search_path = ''
as $$
  select p.ruolo
  from public.profili p
  where p.id = auth.uid() and p.attivo
$$;

create function public.e_titolare()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.ruolo_corrente() = 'titolare', false)
$$;

revoke all on function public.ruolo_corrente() from public, anon;
revoke all on function public.e_titolare() from public, anon;
grant execute on function public.ruolo_corrente() to authenticated;
grant execute on function public.e_titolare() to authenticated;

alter table public.profili enable row level security;

-- Supabase concede di base tutti i permessi sulle nuove tabelle:
-- li togliamo e ridiamo solo quelli necessari.
revoke all on public.profili from anon, authenticated;
grant select on public.profili to authenticated;
-- Solo questi campi sono modificabili (mai l'id o la data di creazione).
grant update (nome, ruolo, attivo) on public.profili to authenticated;

-- Ognuno vede il proprio profilo; il titolare (attivo) li vede tutti.
create policy profili_lettura on public.profili
  for select to authenticated
  using (id = (select auth.uid()) or (select public.e_titolare()));

-- Solo il titolare modifica i profili (es. disattivare un dipendente).
create policy profili_modifica_titolare on public.profili
  for update to authenticated
  using ((select public.e_titolare()))
  with check ((select public.e_titolare()));

-- Nessuna regola di inserimento o cancellazione: dall'app non si può.

-- Il titolare non può togliersi da solo il ruolo o disattivarsi,
-- per non restare chiuso fuori dall'app per errore.
create function public.profili_proteggi_titolare()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.id = auth.uid() and (new.ruolo <> old.ruolo or new.attivo <> old.attivo) then
    raise exception 'Non puoi cambiare il tuo ruolo o disattivare il tuo account'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profili_proteggi_titolare
  before update on public.profili
  for each row execute function public.profili_proteggi_titolare();

-- ---------- Registro attività ----------------------------------------
create table public.registro_attivita (
  id         bigint generated always as identity primary key,
  utente_id  uuid not null default auth.uid() references auth.users (id),
  azione     text not null check (azione ~ '^[a-z][a-z_]{2,39}$'),
  dettagli   jsonb not null default '{}'::jsonb
             check (jsonb_typeof(dettagli) = 'object' and pg_column_size(dettagli) <= 4000),
  creato_il  timestamptz not null default now()
);

comment on table public.registro_attivita is 'Chi ha fatto cosa e quando. Solo aggiunte: nessuna modifica o cancellazione.';

create index registro_attivita_creato_il_idx on public.registro_attivita (creato_il desc);
create index registro_attivita_utente_idx on public.registro_attivita (utente_id, creato_il desc);

alter table public.registro_attivita enable row level security;

revoke all on public.registro_attivita from anon, authenticated;
grant select, insert on public.registro_attivita to authenticated;

-- Un utente attivo scrive eventi solo a proprio nome.
create policy registro_inserimento on public.registro_attivita
  for insert to authenticated
  with check (utente_id = (select auth.uid()) and (select public.ruolo_corrente()) is not null);

-- Solo il titolare legge il registro.
create policy registro_lettura_titolare on public.registro_attivita
  for select to authenticated
  using ((select public.e_titolare()));

-- La data la decide il database, non chi scrive.
create function public.registro_imposta_data()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.creato_il := now();
  return new;
end;
$$;

create trigger registro_imposta_data
  before insert on public.registro_attivita
  for each row execute function public.registro_imposta_data();

-- Blocco totale di modifiche e cancellazioni, valido per chiunque.
create function public.registro_solo_aggiunte()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Il registro attività non si può modificare né cancellare'
    using errcode = '42501';
end;
$$;

create trigger registro_no_modifiche
  before update or delete on public.registro_attivita
  for each row execute function public.registro_solo_aggiunte();

create trigger registro_no_svuotamento
  before truncate on public.registro_attivita
  for each statement execute function public.registro_solo_aggiunte();
