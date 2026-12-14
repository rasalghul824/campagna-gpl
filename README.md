# Campagna GPL

Registro di controllo per la campagna GPL del distributore: ogni cliente ha una tessera legata alla
targa, l'operatore annota data e litri a ogni rifornimento e a 500 litri il cliente riceve 5 € e il conteggio riparte da zero.
Il bonus lo decide il dipendente: l'app serve a **controllare** e a **ritrovare in un attimo** i dati di
una targa (rifornimenti registrati e bonus già dati), per il dipendente e per il titolare.

**Stack (tutto con piano gratuito):** Next.js 16 + TypeScript · Supabase (database PostgreSQL, accesso,
regole RLS) · Tailwind CSS · Gemini Flash per leggere la foto della tessera · Netlify.

## Stato dei lavori

Si passa alla fase successiva solo quando tutti i test della fase sono verdi.

- [x] **Fase 0 · Fondamenta e sicurezza:** progetto, accesso con ruoli (titolare / dipendente), regole del database, registro attività non modificabile, controlli automatici
- [x] **Fase 1 · Dati e calcolo litri:** tessere (una per targa), rifornimenti, bonus dati, annullamento solo dal titolare, calcolo dei litri uguale in app e database
- [x] **Fase 2 · Inserimento a mano:** ricerca per targa, creazione tessera, inserimento di più righe tutto-o-niente (è anche il piano B)
- [x] **Fase 3 · Foto e lettura Gemini:** foto ridotta nel telefono, lettura a schema fisso, righe proposte nel modulo, foto mai salvata, ripiego automatico sull'inserimento a mano
- [x] **Fase 4 · Controlli e conferma:** avvisi su date all'indietro, righe doppie, righe saltate, righe già registrate modificate a penna (segnalate al titolare)
- [x] **Fase 5 · Registro premi:** pulsante "Premio dato" che azzera il conteggio, conferma obbligatoria sotto i 500 L, doppio premio impossibile, annullamenti del titolare con motivo
- [x] **Fase 6 · Ricerca e pannello:** ricerca con parte della targa, elenco clienti (anche "solo da premiare"), totali della campagna, export per Excel, disattivazione del personale, cambio password
- [x] **Correzione tessere:** targa, numero e nota si correggono; una tessera creata per errore si elimina (con copia nell'archivio del titolare). Tessera vuota: chiunque del personale; con righe o premi: solo il titolare. Motivo obbligatorio, tutto nel registro. Migrazione 0009
- [ ] **Fase 7 · Collaudo e lancio:** pronti backup con controllo, prova di ripristino (testata), app installabile sul telefono, guide per Netlify e collaudo, bozza di informativa. Restano le prove sul campo: vedi [`docs/COLLAUDO.md`](docs/COLLAUDO.md)

Dettagli e test di ogni fase: [`docs/ROADMAP.md`](docs/ROADMAP.md). Decisioni e motivazioni:
[`docs/DIARIO.md`](docs/DIARIO.md). Messa in funzione: [`docs/INSTALLAZIONE.md`](docs/INSTALLAZIONE.md). Online (Netlify): [`docs/PUBBLICAZIONE.md`](docs/PUBBLICAZIONE.md).
Collaudo e lancio: [`docs/COLLAUDO.md`](docs/COLLAUDO.md). Informativa (bozza): [`docs/INFORMATIVA.md`](docs/INFORMATIVA.md).

## Sicurezza: due controlli in fila

Non c'è un proxy davanti alle pagine (su Netlify costava oltre un secondo a ogni richiesta).

1. **Pagine e azioni** (`src/lib/server/utente.ts`): ogni pagina, azione e route controlla utente, profilo
   attivo, inattività, verifica del titolare e ruolo. La sessione si rinnova solo in `/sessione`.
2. **Database** (`supabase/migrations/`): le regole RLS decidono cosa può leggere e scrivere ciascuno,
   anche se qualcuno aggirasse l'app. Il registro attività non si può modificare né cancellare da nessuno.

L'app usa solo la chiave *pubblicabile* di Supabase. La chiave *segreta* serve solo allo script che crea
gli account, sul computer del titolare.

## Comandi

| Comando | Cosa fa |
|---|---|
| `npm run dev` | Avvia l'app in locale |
| `npm test` | Test unitari |
| `npm run test:db` | Test delle regole del database (serve PostgreSQL, vedi sotto) |
| `npm run lint` · `npm run typecheck` | Controllo del codice |
| `npm run build` · `npm run verifica-bundle` | Compila e verifica che nessuna chiave segreta finisca nel browser |
| `npm run crea-utente -- --email … --nome "…" --ruolo dipendente` | Crea un account |
| `npm run valuta-lettura` | Misura la precisione della lettura su foto vere in `prove-tessere/` |
| `npm run controlla-database` | Controlla che su Supabase siano applicate tutte le migrazioni |
| `npm run backup` | Copia di sicurezza di tutti i dati, controllata subito |
| `npm run ripristina -- backup/<cartella>` | Prepara il ripristino su un progetto Supabase nuovo |
| `npm run controlla-config` | Controlla le chiavi in `.env.local` (aggiungi `-- --prova-gemini` per provare Gemini) |

I test del database creano un database temporaneo su un PostgreSQL 16 locale
(`DATABASE_URL`, predefinito `postgres://postgres@localhost:5432/postgres`) e simulano le parti di
Supabase che servono (`tests/db/shim-supabase.sql`). Su GitHub girano da soli a ogni modifica.

## Struttura

| Percorso | Cosa fa |
|---|---|
| `supabase/migrations/` | Tabelle e regole di accesso del database |
| `src/app/sessione/route.ts`, `src/lib/sessione.ts` | Rinnovo della sessione e segnale di attività |
| `src/lib/instradamento.ts` | Pagine pubbliche, aree per ruolo, redirect sicuri dopo il login |
| `src/lib/env.ts`, `src/lib/server/env.ts` | Configurazione pubblica e segreta, validate |
| `src/lib/dominio/controlli.ts` | Controlli di coerenza (avvisi, mai blocchi) e righe registrate diverse sulla foto |
| `src/lib/dominio/` | Regole della campagna: targa, righe di rifornimento, calcolo del saldo |
| `src/lib/server/gemini.ts`, `src/lib/dominio/lettura.ts` | Chiamata a Gemini e controllo di ciò che restituisce |
| `src/lib/server/` | Codice solo-server: client Supabase, utente corrente, registro attività |
| `src/app/login/` | Pagina e azioni di accesso/uscita |
| `src/app/tessera/` | Pagina della tessera: riepilogo, righe, bonus, inserimento a mano |
| `src/app/titolare/clienti`, `src/app/titolare/export` | Elenco clienti ed export CSV per Excel |
| `src/app/account/` | Cambio password |
| `src/app/titolare/` | Pannello del titolare (personale e ultime attività) |
| `scripts/crea-utente.mts` | Creazione account (titolare o dipendente) |
| `scripts/controlla-configurazione.mts` | Controlla `.env.local` senza mostrare le chiavi |
| `configurazione/LEGGIMI.md` | Dove e come inserire le chiavi |
| `scripts/valuta-lettura.mts` | Confronta la lettura di Gemini con i risultati giusti scritti a mano |
| `scripts/verifica-bundle.mjs` | Cerca chiavi segrete nel codice spedito al browser |
| `tests/unit`, `tests/db` | Test |
