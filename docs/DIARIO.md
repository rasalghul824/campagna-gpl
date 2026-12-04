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

## 4 dicembre 2026 · Fase 1

**Il saldo non si salva: si ricalcola.** Litri disponibili = somma delle righe valide − 600 × bonus dati.
Un saldo salvato potrebbe "andare fuori sincrono" con le righe; ricalcolato, no. Con poche centinaia di
tessere il calcolo è istantaneo.

**Stessa regola in due posti, controllata da un test.** Il calcolo esiste nell'app (per mostrare subito
il risultato) e nel database (per la ricerca e per fotografare i litri al momento del bonus). Un test
confronta i due su 40 tessere generate a caso.

**Numeri in centesimi di litro.** In JavaScript 0,1 + 0,2 non fa 0,3: le somme si fanno in centesimi e il
database usa numeri decimali esatti.

**Niente si modifica, tutto si annulla.** Righe e bonus non si cambiano e non si cancellano: il titolare li
annulla con un motivo (finisce nel registro) e si reinserisce la riga giusta. Così ogni correzione resta visibile.

**Foglio + riga.** Quando una tessera di carta è piena se ne consegna un'altra con la stessa targa: le righe
si distinguono per foglio (1, 2, …) e numero di riga stampato. La coppia foglio-riga è unica per tessera:
è ciò che, dalla Fase 4, impedirà di registrare due volte la stessa riga caricando di nuovo la stessa foto.

**Limiti di plausibilità.** Massimo 150 litri per riga; date non future e non più vecchie di un anno,
calcolate sull'ora italiana. La targa accetta anche formati esteri o vecchi (4–10 caratteri): il formato
AB123CD dà solo un avviso, non un blocco.

**Controprova dei test.** Indebolite di proposito quattro regole (riga unica, divieto di modifica, arrotondamento
del calcolo, lettura delle tessere): 4 test diventati rossi, poi regole ripristinate.

## 4 dicembre 2026 · Fase 2

**Salvataggio tutto o niente in una funzione del database.** Le righe di un modulo si salvano con una sola
chiamata a `aggiungi_rifornimenti`: è una transazione, quindi o entrano tutte o nessuna. La funzione gira con i
permessi di chi la chiama, così valgono le stesse regole RLS e gli stessi controlli dell'inserimento singolo.

**Due livelli di controllo sulle righe.** L'app controlla prima e indica la riga esatta da correggere (messaggi
chiari per il dipendente); il database ricontrolla comunque tutto. Se i due non fossero d'accordo, vince il database.

**Doppio tocco.** Il pulsante si disattiva durante il salvataggio; se una seconda richiesta arriva lo stesso, il
vincolo "riga unica" la blocca per intero e il dipendente vede che nulla è stato salvato due volte.

**Foglio e riga proposti.** Il modulo propone la riga dopo l'ultima registrata sul foglio più recente: il
dipendente di solito deve scrivere solo i litri.

**Nomi dei colleghi.** Un dipendente non può leggere i profili degli altri (regola della Fase 0), quindi
nell'elenco vede "tu" o "collega". I nomi completi saranno nel pannello del titolare (Fase 6).

**Controllo incrociato in pagina.** Ogni pagina della tessera ricalcola il saldo nell'app e lo confronta con
quello del database: se non coincidono compare un avviso rosso.
