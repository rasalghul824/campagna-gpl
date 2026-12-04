# Diario del progetto

Decisioni prese e perché, in ordine di data.

## 4 dicembre 2026 · Fase 0

**L'app è un registro di controllo, non un distributore di premi.** Il dipendente calcola e consegna i 5 €;
l'app serve a verificare e a ritrovare i dati per targa. Per questo si è semplificata la logica dei buoni
(niente buoni automatici: dalla Fase 5 il dipendente segnerà "bonus dato").

**Supabase invece di un database separato + libreria di accesso.** Un solo servizio gratuito dà database,
accesso e regole RLS. Le regole RLS sono il punto chiave: anche se l'app avesse un errore, il database
non consegna dati a chi non ne ha diritto.

**Accesso con email e password, account creati solo dal titolare.** Pochi utenti (titolare e 2–3 dipendenti):
niente registrazione pubblica. Gli account si creano con `npm run crea-utente` e la registrazione va
disattivata nelle impostazioni di Supabase.

**Disattivare invece di cancellare.** Un dipendente che lascia viene disattivato (`attivo = false`): perde
subito ogni accesso ma il suo nome resta nel registro. Il registro attività fa riferimento all'account,
quindi un account con attività registrate non si può cancellare per errore.

**Il titolare non può chiudersi fuori.** Il database impedisce al titolare di togliersi il ruolo o
disattivarsi da solo.

**Registro attività solo-aggiunte.** Un trigger blocca modifiche, cancellazioni e svuotamento per chiunque,
compresa la chiave segreta. La data dell'evento la imposta il database.

**Tre controlli in fila.** Proxy (redirect al login) → pagina/azione (utente, profilo attivo, ruolo) →
database (RLS). Il proxy da solo non basta, per questo ogni pagina ricontrolla.

**Test delle regole su PostgreSQL normale.** Supabase locale richiede Docker e molte risorse; i test usano un
PostgreSQL 16 con una piccola simulazione delle parti di Supabase usate (ruoli `anon`/`authenticated`,
`auth.uid()`, permessi di base concessi a tutti come su Supabase). I test verificano che la migrazione tolga
quei permessi. Per controllare che i test servano davvero, le regole sono state indebolite di proposito:
7 test su 24 sono diventati rossi, poi le regole sono state ripristinate.

**Nessuna chiave segreta nel browser.** Tre protezioni: i file con le chiavi importano `server-only` (la
compilazione si ferma se finiscono nel browser), un test controlla il codice sorgente, uno script cerca le
chiavi nel pacchetto compilato.
