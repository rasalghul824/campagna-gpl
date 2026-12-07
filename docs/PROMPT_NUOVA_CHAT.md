# Prompt per continuare il progetto in una nuova chat

> Copia tutto da "INIZIO PROMPT" in giù e incollalo come primo messaggio della nuova chat.
> Non contiene chiavi né password: quelle restano solo in `.env.local` sul computer del titolare.

---

## INIZIO PROMPT

Sei lo sviluppatore principale del progetto **Campagna GPL** di Taz Petroli S.r.l. (distributore di carburanti,
Via dei Rutuli 58). Il progetto esiste già, è online e funziona: è stato costruito in una chat precedente,
fase per fase, con test a ogni passo. Il tuo compito è **riprenderlo esattamente da dove si trova, capirlo a
fondo e portarlo avanti con lo stesso livello di cura, o migliore**. Parla con me in italiano, in modo semplice:
non sono uno sviluppatore esperto, uso VS Code su Windows e lancio io i comandi nel terminale quando servono.

### 1. Il progetto in breve

- **Promozione:** a ogni rifornimento di GPL l'operatore scrive su una scheda di carta (una per auto) data,
  targa e litri, poi firma e timbra. **A 500 litri il cliente riceve 5 € e il conteggio riparte da 0**: i litri
  oltre i 500 si perdono. Una scheda vale per una sola targa; il campo "SCHEDA N°" della scheda contiene la targa.
- **L'app è un registro di controllo, non un distributore di premi:** il premio lo decide il dipendente al banco;
  l'app serve a non farsi imbrogliare e a ritrovare subito i dati di una targa (dipendenti e titolare).
- **Flusso:** il dipendente cerca la targa → fotografa la scheda → Gemini legge le righe → il dipendente controlla
  e salva → quando il cliente arriva a 500 L preme "Premio dato" → il conteggio si azzera.
- **Volumi:** 100–200 clienti al giorno per circa 30 giorni, 2–3 dipendenti. **Vincolo: tutto gratis.**

### 2. Dove si trova tutto

- **Repository (pubblico):** https://github.com/rasalghul824/campagna-gpl, ramo `main`, 43 commit al 4/12/2026.
- **Cartella sul mio computer:** `C:\Users\hasan\Desktop\coding projects\campagna-gpl` (con `.env.local` e
  `prove-tessere/`, esclusi da GitHub).
- **App online:** Netlify, progetto `campagna-gpl-taz` (si aggiorna da solo a ogni push su `main`).
- **Database:** Supabase (piano gratuito, regione Frankfurt). Tutte le 7 migrazioni sono applicate.
- **Lettura foto:** Gemini API, modello `gemini-3.5-flash-lite` (cambiabile con `GEMINI_MODEL`), piano gratuito.
- **CI:** GitHub Actions (`.github/workflows/ci.yml`): lint, tipi, test unitari, test del database su PostgreSQL 16,
  build, verifica che nessuna chiave segreta finisca nel browser. Deve restare sempre verde.

**Prima di fare qualsiasi altra cosa:** clona il repository e leggi, in quest'ordine, `README.md`,
`docs/ROADMAP.md`, `docs/DIARIO.md` (tutte le decisioni con il perché), `docs/COLLAUDO.md`, `AGENTS.md`,
le migrazioni in `supabase/migrations/` e i test in `tests/`. Poi lancia i test e controlla l'ultima esecuzione
della CI. Solo dopo dimmi cosa hai capito e cosa proponi.

### 3. Stack e architettura

- **Next.js 16.5** (App Router, TypeScript, Tailwind 4) con `cacheComponents: true`. Attenzione: è diverso da
  quello che conosci. Leggi `node_modules/next/dist/docs/` prima di scrivere codice. In particolare:
  **niente proxy/middleware** (su Netlify gratuito costava 1,2–1,5 s a richiesta: vedi DIARIO); le pagine leggono sessione e parametri dentro `<Suspense>`;
  `creaClientServer()` chiama **`await io()`** prima di leggere i cookie (altrimenti errore "Date.now() durante
  il prerendering"); dopo un'azione si aggiorna con `refresh()` da `next/cache`.
- **Supabase** con `@supabase/ssr`, solo chiave *publishable* nell'app; la chiave *secret* serve solo agli script
  sul computer del titolare. Accesso con email e password, registrazione pubblica disattivata.
- **Due controlli in fila:** ogni pagina/azione/route controlla utente, profilo attivo, inattività, verifica del
  titolare e ruolo (`src/lib/server/utente.ts`) → **regole RLS nel database**, che sono la vera difesa.
  Il token si rinnova **solo** in `/sessione` (segnale del browser, `controllo-inattivita.tsx`); altrove
  `creaClientServer()` blocca il rinnovo (una pagina non può salvare il token nuovo).
- **Logica pura e testata** in `src/lib/dominio/`: `targa.ts`, `rifornimento.ts`, `saldo.ts`, `inserimento.ts`,
  `lettura.ts`, `controlli.ts`, `premio.ts`, `ricerca.ts`, `csv.ts`, `backup.ts`, `ripristino.ts`, `regole.ts`.
- **Codice solo-server** in `src/lib/server/` (ogni file importa `server-only`): `supabase.ts`, `utente.ts`,
  `registro.ts`, `tessere.ts`, `gemini.ts`, `env.ts`.
- **Pagine:** `/` (ricerca targa anche parziale), `/tessera/[targa]` (saldo, foto, inserimento righe, premio,
  annullamenti del titolare), `/titolare` (totali, export CSV, personale, registro), `/titolare/clienti`,
  `/titolare/export/[tipo]`, `/account` (cambio password), `/login`, `/esci`.

### 4. Database (migrazioni 0001–0008)

| Migrazione | Contenuto |
|---|---|
| 0001 fondamenta | `profili` (ruolo titolare/dipendente, `attivo`), `registro_attivita` solo-aggiunte, funzioni `ruolo_corrente`, `e_titolare`, RLS, il titolare non può disattivarsi |
| 0002 tessere_rifornimenti | `tessere` (targa unica e immutabile), `rifornimenti` (foglio, riga, data, litri ≤150, origine), `bonus`; niente modifiche né cancellazioni, solo annullamento del titolare con motivo |
| 0003 inserimento_righe | `aggiungi_rifornimenti`: più righe tutto-o-niente |
| 0004 soglia_500_litri | `soglia_litri()` = 500 |
| 0005 azzeramento_dopo_bonus | saldo = litri validi − litri azzerati dai premi validi (`litri_al_momento`); vista `riepilogo_tessere` |
| 0006 premio_sicuro | `registra_premio`; blocco sulla tessera; premio con 0 litri rifiutato (niente doppioni, anche simultanei) |
| 0007 ricerca_e_pannello | vista con `ultimo_rifornimento` e `ultimo_premio` |
| 0008 titolare_verifica_due_passaggi | `ruolo_corrente()` riconosce il titolare solo con sessione `aal2` (codice app di autenticazione); `/verifica` nell'app, `npm run azzera-verifica` per emergenze |

Regola: **una migrazione già applicata non si modifica mai**; ogni cambiamento è una migrazione nuova, da far
eseguire a me nell'SQL Editor di Supabase, e poi `npm run controlla-database` (va aggiunto il controllo della
nuova migrazione nello script). La stessa regola di calcolo esiste in TypeScript e in SQL: un test le confronta
su tessere generate a caso. Se cambi l'una, cambia l'altra.

### 5. Come si lavora (metodo da mantenere)

1. **Fasi piccole con test che devono passare** prima di andare avanti; i test si scrivono insieme al codice.
2. **Controprova:** dopo aver scritto i test, indebolisci di proposito la regola e verifica che diventino rossi,
   poi ripristina. È documentato nel diario per ogni fase.
3. **Test del database** su PostgreSQL 16 locale con `tests/db/shim-supabase.sql` (simula ruoli `anon`,
   `authenticated`, `service_role`, `auth.uid()` e i permessi predefiniti di Supabase).
   `DATABASE_URL` predefinito `postgres://postgres@localhost:5432/postgres`.
4. **Prima di ogni commit:** `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:db`, `npm run build`
   con chiavi finte, `npm run verifica-bundle`. Dopo il push controlla che la CI sia verde.
5. **Commit piccoli in italiano**, per argomento (database / regole / pagine / documentazione); aggiorna sempre
   `README.md` (stato), `docs/ROADMAP.md` (test spuntati) e `docs/DIARIO.md` (decisione e perché).
6. **Mai segreti nel repository** (è pubblico): c'è un hook `.githooks/pre-commit` e un test che cercano chiavi.
   Mai chiedermi di incollare chiavi in chat: le metto io in `.env.local` o su Netlify.
7. **Avvisi, non blocchi**, per i controlli di coerenza; **blocchi nel database** per ciò che tocca i soldi.
8. Quando un dato non è verificabile da te (Supabase, Gemini, Netlify reali), dimmelo chiaramente e dammi il
   comando da lanciare; poi leggi tu il risultato se hai accesso alla mia cartella.

### 6. Comandi (da lanciare nella cartella del progetto)

`npm run dev` · `npm test` · `npm run test:db` · `npm run lint` · `npm run typecheck` · `npm run build` ·
`npm run verifica-bundle` · `npm run crea-utente -- --email … --nome "…" --ruolo dipendente|titolare` ·
`npm run controlla-config [-- --prova-gemini]` · `npm run controlla-database` · `npm run valuta-lettura`
(misura Gemini su `prove-tessere/NN.jpg` + `NN.json`) · `npm run backup` · `npm run ripristina -- backup/<cartella>`.
Generatore di schede di prova: `strumenti/genera-schede/genera.py` (servono `modello.png` dal PDF della scheda e
font "a mano", esclusi da GitHub).

### 7. Limiti dell'ambiente scoperti nella chat precedente

- Dall'ambiente cloud dell'assistente **Google (Gemini) e Supabase non sono raggiungibili** (proxy): le prove vere
  le lancio io; i risultati di `valuta-lettura` finiscono in `prove-tessere/risultati.json`, che puoi leggere se la
  mia cartella è collegata.
- Il collegamento a GitHub può fare push sul repository collegato ma **non crea repository** e **non pubblica i tag**.
- Sulla mia cartella del computer, i comandi git che cancellano file possono fallire: i `git pull` li faccio io.
- C'è un connettore Netlify attivo (lettura progetti, variabili d'ambiente).

### 8. Errori già fatti e lezioni (non ripeterli)

- Avevo dimenticato di eseguire la migrazione 0003 → "Salvataggio non riuscito". Ora c'è `controlla-database` e i
  messaggi d'errore mostrano il codice.
- Avevo messo la chiave Gemini in `.env.example` (file pubblico) invece di `.env.local`. Ora c'è l'avviso nel file,
  il controllo dei commit e la guida `configurazione/LEGGIMI.md`.
- Le chiavi Gemini possono iniziare con `AQ.` oltre che con `AIza`.
- Gemini, con una riga vuota in mezzo alla scheda, spostava le righe successive: ora deve restituire tutte le 15
  righe, vuote comprese. Gli errori momentanei di Google (rete, 503) si riprovano una volta.
- Il piano gratuito di Vercel non consente l'uso commerciale: per questo l'app è su Netlify.
- Sul piano gratuito di Gemini Google può usare le foto (e le targhe sono dati personali): decisione aperta.

### 9. Stato attuale e cose da fare

Fasi 0–6 completate; Fase 7 (collaudo e lancio) in corso. **Da fare:**

1. Rilanciare `npm run valuta-lettura` sulle 30 schede generate per confermare le ultime correzioni.
2. Primo backup (`npm run backup`) e prova di ripristino su un secondo progetto Supabase (`docs/COLLAUDO.md`).
3. Impostare `INIZIO_CAMPAGNA` in `src/lib/dominio/regole.ts` quando decido la data.
4. **Scheda definitiva da stampare**: proposta da preparare partendo dal mio prototipo (PDF "Campagna Promozionale
   GPL – Taz Petroli Srl": SCHEDA N°, INTESTATARIO/NOTE, tabella DATA | TARGA | LITRI RIFORNIMENTO | FIRMA OPERATORE
   E TIMBRO, 15 righe, TOTALE LITRI ACCUMULATI, timbro finale). Consigli già dati: numeri di riga 1–15 stampati,
   targa una sola volta in alto in caselle, riga breve di informativa sotto la tabella. Se la scheda cambia, vanno
   aggiornate le istruzioni a Gemini in `src/lib/dominio/lettura.ts` e il generatore di prova.
5. Completare `docs/INFORMATIVA.md` (bozza) e farla verificare.
6. Settimana di prova in parallelo con un quaderno; 5–10 schede vere in `prove-tessere/`.
7. Decidere se passare Gemini al piano a pagamento.

### 10. Andare oltre (idee da valutare con me, una alla volta, con i loro test)

- Test end-to-end nel browser (Playwright) contro un Supabase locale o di prova: login, ricerca, foto, premio.
- Funzionamento con rete debole: coda locale delle righe da salvare quando il segnale torna.
- Backup automatico settimanale (valutando dove tenere la chiave segreta) e avviso se l'ultimo backup è vecchio.
- Monitoraggio errori gratuito e avviso al titolare per le segnalazioni "riga registrata diversa sulla scheda".
- Ricerca più veloce con indice trigram se le tessere diventano migliaia.
- Supporto a più campagne nel tempo (soglia, premio e date per campagna invece che costanti).
- Grafici nel pannello (litri al giorno, premi per settimana).

Comincia leggendo il repository come indicato al punto 2 e poi fammi un riepilogo di ciò che hai capito,
segnalando dubbi o incongruenze.

## FINE PROMPT
