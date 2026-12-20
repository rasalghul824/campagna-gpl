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

## 4 dicembre 2026 · Fase 3

**La foto non si salva.** Viene ridotta nel telefono, mandata a Gemini e scartata; nel telefono resta solo in
memoria, per confrontarla con le righe proposte. Niente archivio di foto con targhe: meno dati personali, niente
spazio occupato su Supabase.

**Gemini propone, il dipendente decide.** La lettura riempie il modulo della Fase 2: le righe si vedono, si
correggono e si salvano con lo stesso pulsante, con gli stessi controlli. Le righe salvate dopo una lettura
sono segnate con origine "foto".

**Mai scartare in silenzio.** Una riga incerta, senza timbro o con valori fuori regola viene proposta con un
avviso giallo, non tolta: è il dipendente a guardare la foto e decidere.

**Targa diversa = conferma obbligatoria.** Se sulla foto c'è un'altra targa, il pulsante Salva si sblocca solo
dopo aver spuntato "ho controllato". Gemini può sbagliare una lettera, quindi non si blocca del tutto.

**Ogni errore porta al modulo manuale.** Quota esaurita, chiave sbagliata, rete assente, risposta strana: il
dipendente vede un messaggio chiaro e continua a mano. L'app non si ferma mai per colpa della lettura.

**Modello configurabile.** Predefinito `gemini-3.5-flash-lite` (veloce, economico); si cambia con
`GEMINI_MODEL` senza toccare il codice. `npm run controlla-config -- --prova-gemini` dice se il modello è
disponibile per la chiave.

**Istruzioni contro testi estranei.** Le istruzioni a Gemini dicono di ignorare qualsiasi testo che non faccia
parte della tessera, e comunque la risposta passa per uno schema rigido e per gli stessi controlli dell'inserimento a mano.

**Privacy.** Sul piano gratuito Google può usare le foto per migliorare i suoi servizi e le sue condizioni
chiedono di non inviare dati personali (la targa lo è). Decisione del titolare: per ora piano gratuito;
da indicare nell'informativa ai clienti. Passare al piano a pagamento non richiede modifiche al codice.

**Da fare:** misurare la precisione su 30–50 tessere vere con `npm run valuta-lettura`.

## 4 dicembre 2026 · Soglia a 500 litri e scheda vera

**500 litri invece di 600.** Decisione del titolare (numero tondo), presa prima dell'avvio. Cambiata in un solo
punto per parte: `SOGLIA_LITRI` nell'app e `soglia_litri()` nel database (migrazione 0004); un test verifica che
coincidano. Nessun dato salvato da correggere: il saldo si ricalcola sempre dalle righe. Le voci precedenti del
diario che parlano di 600 litri descrivono la regola di allora.

**Lettura adattata alla scheda vera.** Il prototipo di scheda (Taz Petroli) ha le colonne DATA, TARGA, LITRI
RIFORNIMENTO, FIRMA OPERATORE E TIMBRO, il numero in "SCHEDA N°" e righe non numerate. Le istruzioni a Gemini ora
descrivono questa scheda: il numero di riga è la posizione contando dall'alto, la targa di ogni riga viene
confrontata con quella della tessera (avviso se diversa), totale e timbro finale vengono ignorati.

**Azzeramento dopo il premio.** Chiarimento del titolare: raggiunti i 500 litri il cliente riceve 5 € e riparte
da 0; i litri in più non passano al giro dopo. Cambiato il calcolo (migrazione 0005 e `saldo.ts`): ogni premio
registra i litri che azzera (`litri_al_momento`, calcolati dal database al momento del premio), e i litri raccolti
sono la somma delle righe valide meno i litri azzerati dai premi validi. Così il calcolo resta indipendente
dall'ordine di inserimento e annullare un premio restituisce esattamente i litri che aveva azzerato.
Nota: una riga inserita dopo un premio conta per il giro nuovo, anche se ha una data precedente.

**SCHEDA N° = targa.** Sulla scheda il numero della scheda è la targa stessa: Gemini legge la targa da lì (o dalle
righe se manca) e il campo "numero tessera" non viene più chiesto nell'app.

**Controprova.** Fatto contare al database anche i premi annullati: 2 test diventati rossi (incluso il confronto
app/database su 40 tessere casuali), poi regola ripristinata.

## 4 dicembre 2026 · Fase 4

**Avvisi, non blocchi.** I controlli di coerenza (date all'indietro, righe doppie, righe saltate, data prima della
campagna) mostrano un avviso giallo sulla riga ma non impediscono di salvare: ci sono casi veri che li fanno
scattare (es. una riga lasciata vuota per errore). Decide il dipendente, che ha la scheda in mano.

**Modifiche a penna = segnalazione al titolare.** Il caso più importante contro chi bara: un cliente che corregge
a penna una riga già registrata (40 → 90). Le righe registrate non cambiano mai, ma se la foto mostra valori
diversi compare un riquadro rosso e la segnalazione finisce nel registro, visibile nel pannello del titolare con
la targa. Si confrontano solo valori letti con sicurezza, per non riempire il registro di falsi allarmi.

**Stessi controlli a mano e da foto.** Le funzioni sono pure (`src/lib/dominio/controlli.ts`) e girano anche nel
telefono mentre si scrive, quindi gli avvisi compaiono subito.

## 4 dicembre 2026 · Correzioni e Fase 5

**Sessione letta sempre al momento.** Next.js 16 segnalava "Date.now() durante il prerendering" sulle pagine con
utente: la verifica del token usa l'ora corrente. Ora `creaClientServer` chiama `await io()` prima di leggere la
sessione, come indica la documentazione: tutto ciò che dipende dall'utente si calcola a ogni richiesta.

**Errori leggibili.** Un salvataggio fallito ora mostra il codice d'errore e lo scrive nel terminale; lo script
`npm run controlla-database` dice quali migrazioni risultano applicate su Supabase.

**Premio: il database non permette doppioni.** Un premio azzera i litri, quindi un secondo premio subito dopo
troverebbe 0 litri: il database lo rifiuta. Per due tocchi davvero simultanei (due telefoni) il premio blocca la
riga della tessera finché non è registrato; il secondo aspetta, trova 0 litri e viene rifiutato.

**Sotto soglia: decide il dipendente, ma resta scritto.** Si può dare il premio prima dei 500 litri (casi
particolari), solo spuntando una conferma; la conferma è ricontrollata sul server e il premio compare come
"sotto soglia" nell'elenco e nel registro.

## 4 dicembre 2026 · Fase 6

**Ricerca che perdona.** Si può scrivere solo un pezzo di targa (es. "123"): se la targa esiste esatta si apre
subito, altrimenti compare l'elenco. Il testo viene normalizzato come le targhe, quindi contiene solo lettere e
cifre: non può alterare la ricerca nel database.

**Export pensati per Excel in italiano.** Separatore ";" e virgola decimale (altrimenti Excel italiano mette tutto
in una colonna), segno BOM per le lettere accentate, e le celle che iniziano con = + - @ vengono neutralizzate
perché Excel non le esegua come formule.

**Letture complete a blocchi.** Supabase restituisce al massimo 1000 righe per richiesta: elenco ed export
leggono a blocchi, così con 6.000 rifornimenti al mese non si perde nulla.

**Cambio password con verifica.** Per cambiare la password serve quella attuale: chi trova un telefono già
collegato non può impossessarsi dell'account.

**Disattivare dal pannello.** Il titolare disattiva o riattiva il personale con un pulsante; il database impedisce
comunque al titolare di disattivare sé stesso, e la modifica finisce nel registro.

## 4 dicembre 2026 · Prova su 30 schede generate

Prima misura con `npm run valuta-lettura` su 30 schede compilate e fotografate al computer: le 22 lette sono
state tutte con la targa giusta; 166 date e 167 litri giusti su 170 righe trovate. Due difetti, corretti:

**Righe vuote in mezzo.** Sulle 2 schede con una riga lasciata vuota, Gemini numerava le righe successive come
se la vuota non ci fosse (tutte spostate di una). Ora deve restituire tutte le 15 righe della tabella, comprese
le vuote segnate "vuota": contarle diventa esplicito e l'app tiene solo le compilate. Resta valido il consiglio
di stampare i numeri 1–15 sulla scheda.

**Errori momentanei di Google.** 8 foto su 30 sono fallite per errori di rete o di servizio momentanei di Google.
Ora l'app riprova da sola una volta (dopo 1,5 secondi) per errori di rete e 500/502/503/504; la quota esaurita
non si riprova subito. Anche lo script di misura riprova questi errori.

## 4 dicembre 2026 · Fase 7

**Backup che si controlla da solo.** Il piano gratuito di Supabase non offre copie scaricabili: `npm run backup`
salva tutte le tabelle e gli account sul computer del titolare e subito dopo ricalcola dal backup il saldo di ogni
tessera, confrontandolo con il database. Se non coincide, il backup è da rifare.

**Ripristino provato davvero.** Lo script SQL di ripristino inserisce i dati come sono (date, autori,
annullamenti): per farlo sospende i controlli automatici delle tabelle solo dentro la transazione e li riattiva
alla fine. Un test automatico fa il giro completo (dati → backup → database nuovo → ripristino) e verifica
dati e saldi identici e regole di nuovo attive; togliendo la riattivazione dei controlli il test diventa rosso.

**App sul telefono.** Manifest e icona: i dipendenti la aggiungono alla schermata Home e la aprono come un'app.


**Netlify invece di Vercel.** Il piano gratuito di Vercel è riservato all'uso personale non commerciale; un'app
usata dall'azienda per lavoro richiederebbe Vercel Pro. Il piano gratuito di Netlify consente l'uso commerciale e
supporta Next.js con il suo adattatore ufficiale: configurazione in `netlify.toml`, guida in `docs/PUBBLICAZIONE.md`.

## 5 dicembre 2026 · Velocità su Netlify

Dai log di Netlify (ultime 24 ore): nessun errore, ma pagine lente in modo irregolare: a server già avviato
0,2–0,3 s, al primo avvio 1–3 s (fino a 7 s). Due cause:

**Server che si spegne.** Senza visite per qualche minuto la funzione di Netlify si spegne e la richiesta
successiva paga l'avvio. Aggiunti `/salute` (risponde "ok", nessun dato, sempre calcolato al momento) e la
funzione programmata `tieni-caldo` che lo chiama ogni 5 minuti nell'orario di lavoro.

**Server e database in due continenti.** Sul piano gratuito le funzioni di Netlify girano in Ohio (la regione
si cambia solo dal piano Pro), il database è a Francoforte: ogni lettura costa circa 0,1 s. Ridotte le attese
in fila: l'utente corrente si legge una volta per richiesta (`cache` di React); nella pagina della tessera il
riepilogo si legge insieme al controllo dell'utente; nel pannello del titolare tutte le letture partono insieme
al controllo del ruolo. Il controllo dell'utente resta il primo a decidere: se non è valido si va al login
qualunque cosa abbiano risposto le letture (che il database comunque filtra con le sue regole).

**Opzione da decidere:** spostare Supabase in Ohio annullerebbe il ritardo tra server e database; si fa con
backup e ripristino, ma i dati sarebbero conservati negli USA (informativa da aggiornare).

## 5 dicembre 2026 · Errore dopo il login

Dopo l'accesso a volte compariva "This page couldn't load" (con ricarica tornava a posto). Nei log, poco dopo
il login, il proxy rispondeva con redirect 307 a una richiesta di azione del server (POST con Next-Action):
il navigatore di Next.js non la sa leggere. Ora il proxy non fa redirect alle azioni; le controlla
`richiediUtente`, che manda al login chi non è collegato (e a `/esci` solo chi è disattivato). Le navigazioni
interne (intestazioni RSC) invece Next.js le nasconde al proxy e ne segue i redirect da solo.

## 5 dicembre 2026 · Sicurezza degli accessi

Dopo un'analisi di sicurezza (SQL injection, XSS, cookie, scalata di privilegi: nessuna falla trovata),
quattro rinforzi:

**Registrazioni pubbliche chiuse** (impostazione di Supabase, controllata da `controlla-database`).

**Verifica in due passaggi obbligatoria per il titolare.** Migrazione 0008: `ruolo_corrente()` riconosce il
titolare solo se il token ha `aal = aal2` (codice dell'app di autenticazione confermato). Con la sola
password il titolare vede solo il proprio profilo; tutto il resto è negato dal database. L'app lo porta a
`/verifica` (prima volta: QR da inquadrare). Test sul database con sessioni aal1/aal2 e prova di sabotaggio.
Emergenza: `npm run azzera-verifica`.

**CSP e cookie httpOnly.** Regole di sicurezza dei contenuti in `next.config.ts` (script, connessioni,
immagini e moduli solo da questo sito). Senza "nonce": richiederebbe di rinunciare alle pagine pre-generate,
quindi `'unsafe-inline'` resta per gli script; la protezione principale contro il furto di sessione è che i
cookie di Supabase ora sono `httpOnly` (l'app non usa Supabase dal browser).

**Uscita per inattività dopo 20 minuti.** Decisa dal proxy con il cookie `campagna_attivita` (httpOnly,
rinnovato a ogni richiesta; mancante, non valido o nel futuro = scaduto). Nel browser
`controllo-inattivita.tsx` porta a `/esci?motivo=inattivita` allo scadere e, mentre si usa la pagina senza
salvare, avvisa il server ogni 4 minuti tramite `/salute`.

## 7 dicembre 2026 · Via il proxy: un secondo e mezzo in meno a ogni azione

App in uso, ogni azione 3–5 s. Nei dettagli delle richieste di Netlify il tempo si divide così: la funzione
edge che esegue il proxy (`___netlify-edge-handler-node-middleware`) impiega 1,2–1,5 s quasi ogni volta,
anche per `/salute` senza cookie, dove il server vero risponde in 0,05 s. È l'avvio della funzione edge:
le sue copie vivono poco e stanno vicino a chi chiama, quindi `tieni-caldo` (dall'Ohio) non le scalda per i
telefoni in Italia.

Tolto il proxy. Ciò che faceva:
- **controllo d'accesso:** c'era già in ogni pagina, azione e route (`richiediUtente`), ora è l'unico in app;
- **uscita per inattività:** spostata in `statoAccesso` (limite server 25 min, browser 20 min);
- **rinnovo del token:** solo in `/sessione`. Il browser la chiama all'apertura della pagina e ogni 4 minuti di
  attività; rinnova il token quando mancano meno di 30 minuti alla scadenza, quindi durante l'uso il token
  non scade mai (30 > 25 + 4, verificato da un test). Altrove `creaClientServer()` blocca il rinnovo con una
  risposta finta: Supabase dà un token di rinnovo nuovo a ogni uso e una pagina non può salvarlo; se lo
  consumasse, l'utente verrebbe sbattuto fuori. Test con la vera libreria di Supabase. Ripiego, se mai una
  pagina trovasse il token scaduto: redirect a `/sessione`, che rinnova e torna alla home.

Nessuna modifica al database né ai dati.

## 14 dicembre 2026 · Correggere ed eliminare le tessere

Richiesta: poter correggere una tessera creata con la targa sbagliata, o eliminarla del tutto. Finora il
database lo vietava a tutti (la targa era fissa e le tessere si potevano solo disattivare).

**Come.** Migrazione 0009 con due funzioni, `correggi_tessera` (targa, numero, nota) ed `elimina_tessera`.
Le modifiche e le cancellazioni dirette restano vietate a tutti, chiave segreta compresa: i blocchi esistenti
lasciano passare solo l'operazione che una delle due funzioni sta facendo, su quella tessera, in quella
transazione (impostazione interna `campagna.correzione_tessera` / `campagna.eliminazione_tessera`). Il
personale comunque non ha il permesso di cancellare o di cambiare la targa: anche impostando a mano quel
valore non succede nulla (c'è un test).

**Chi.** Tessera vuota (nessuna riga e nessun premio, nemmeno annullati): chiunque del personale, perché è il
caso del dipendente che ha appena sbagliato a scrivere e non ha valore per imbrogliare. Con righe o premi:
solo il titolare (con il codice, migrazione 0008). La funzione blocca la tessera (`for update`) prima di
controllare, così nessuno aggiunge righe nel frattempo.

**Tracce.** Motivo obbligatorio (3–200 caratteri). Il registro attività annota prima e dopo della correzione,
e per l'eliminazione targa, conteggi e motivo. Della tessera eliminata resta una copia completa (tessera, righe,
premi) nella nuova tabella `tessere_eliminate`: la legge solo il titolare (pannello → "Tessere eliminate"),
non si modifica né si cancella. Il registro non bastava: ha un limite di 4000 byte per evento. La tabella è
entrata nel backup e nel ripristino (i backup più vecchi, senza il file, si ripristinano con l'archivio vuoto).

**Nell'app.** Nella pagina della tessera, "Correggi tessera" ed "Elimina tessera" (per eliminare si riscrive
la targa, per evitare tocchi distratti). Se la nuova targa ha già una sua tessera la correzione è rifiutata:
unire due tessere non è previsto (si annullano le righe di una e si reinseriscono sull'altra). La nota della
tessera ora si vede nell'intestazione (aggiunta alla vista `riepilogo_tessere`).

**Test.** 13 test nuovi sul database e 9 unitari. Controprova: togliendo il controllo "solo il titolare se
la tessera non è vuota" diventano rossi 3 test; lasciando passare qualunque cancellazione di righe ne
diventano rossi 2 (anche quello vecchio della Fase 1). Test del database eseguiti in locale con PostgreSQL 16
temporaneo (`embedded-postgres`, fuori dal progetto).

## 20 dicembre 2026 · Clienti più fedeli

Richiesta: vedere subito quante volte ha fatto rifornimento ogni cliente, per sapere chi sono i più fedeli.
Solo per il titolare.

**Cosa si vede.** Nel pannello del titolare, il riquadro "Clienti più fedeli" con i primi 5 e il link alla
classifica completa. Nell'elenco clienti, il nuovo ordine "Più fedeli" (`/titolare/clienti?ordine=rifornimenti`)
con la posizione in classifica; su ogni riga dell'elenco, in qualunque ordine, il numero di rifornimenti.
Nell'export "Scarica clienti" la nuova colonna "Rifornimenti".

**Come si conta.** Un rifornimento = una riga valida della scheda; le righe annullate non contano. A parità di
rifornimenti viene prima chi ha più litri in totale, poi la targa. In questa classifica non si mettono in cima
i clienti da premiare (negli altri ordini sì, come prima).

**Chi lo vede.** Pagine e export erano già solo del titolare (`richiediTitolare`: al dipendente risultano
inesistenti; serve anche il codice della verifica in due passaggi). Il conteggio si fa nell'app
(`conteggioRifornimenti` in `src/lib/server/tessere.ts`, che legge solo l'id della tessera delle righe valide):
nessuna migrazione, niente da applicare su Supabase.

**Test.** 3 test unitari nuovi (`tests/unit/pannello.test.ts`) e 2 sul database (`tests/db/pannello.test.ts`: conteggio giusto per il titolare senza righe annullate; nulla per titolare senza codice, anonimi e account disattivati). Controprova: togliendo l'ordine per rifornimenti diventano rossi 2 test unitari; contando anche le righe annullate diventa rosso il test sul database. Suite completa: 209 test verdi.
