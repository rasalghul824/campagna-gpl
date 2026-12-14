# Piano di sviluppo

Ogni fase ha i suoi test: si passa alla successiva solo quando sono tutti verdi.
L'app è un **registro di controllo**: il bonus da 5 € ogni 500 litri lo decide il dipendente,
l'app serve a verificare e a ritrovare subito i dati di una targa.

## Fase 0 · Fondamenta e sicurezza ✅

**Costruito:** progetto Next.js + Supabase; accesso con email e password; ruoli titolare e dipendente;
regole RLS sul database; registro attività solo-aggiunte; chiavi segrete solo sul server; intestazioni
di sicurezza; controlli automatici su GitHub.

**Test che devono passare:**
- [x] Senza accesso non si vede nulla (né pagine né dati)
- [x] Il dipendente vede solo il proprio profilo, non può promuoversi né toccare i colleghi
- [x] Il titolare vede tutto il personale, può disattivare un dipendente, non può chiudersi fuori da solo
- [x] Un account disattivato o senza profilo non può fare nulla
- [x] Il registro non si modifica né si cancella, nemmeno con la chiave segreta o da amministratore
- [x] La data degli eventi la decide il database
- [x] Dopo il login si torna solo a pagine interne (niente redirect verso altri siti)
- [x] Le chiavi segrete non compaiono nel codice del browser

**Da fare con il titolare (una volta):** creare il progetto Supabase, applicare la migrazione, disattivare
la registrazione pubblica, creare gli account. Istruzioni in [`INSTALLAZIONE.md`](INSTALLAZIONE.md).

## Fase 1 · Dati e calcolo litri ✅

**Costruito:** tabelle `tessere` (una per targa, targa normalizzata e non modificabile), `rifornimenti`
(foglio, riga, data, litri), `bonus` (litri al momento calcolati dal database); annullamento con motivo
solo dal titolare, scritto nel registro; vista `riepilogo_tessere`; calcolo del saldo in
`src/lib/dominio/saldo.ts` e nella funzione SQL `calcola_riepilogo`.

**Regola del saldo (aggiornata il 4/12):** a 500 litri il cliente riceve 5 € e il conteggio riparte da 0;
i litri oltre i 500 non passano al giro dopo. Ogni premio registra i litri che azzera (calcolati dal database):
litri raccolti = litri delle righe valide − litri azzerati dai premi validi. Annullare un premio restituisce i suoi litri.

**Test che devono passare:**
- [x] 499 L → niente premio; 500 L → premio; dopo il premio si riparte da 0 (soglia 500 L e azzeramento dal 4/12)
- [x] Litri a zero, negativi, oltre 150 o scritti in modo ambiguo rifiutati; virgola italiana accettata
- [x] Nessun errore di arrotondamento sui decimali; ordine delle righe e ricalcolo non cambiano il risultato
- [x] Targa normalizzata (AB 123 CD → AB123CD); una targa = una tessera; la targa non cambia mai
- [x] Stessa riga della stessa tessera registrata una volta sola
- [x] Date future o più vecchie di un anno rifiutate (ora italiana)
- [x] Righe e bonus non si modificano né si cancellano, nemmeno con la chiave segreta; tessere solo disattivate
- [x] Solo il titolare annulla, con motivo, una volta sola; l'annullamento finisce nel registro
- [x] I litri al momento del bonus li calcola il database, il dipendente non può falsificarli
- [x] Il calcolo dell'app e quello del database coincidono su 40 tessere casuali

## Fase 2 · Inserimento a mano ✅

**Costruito:** ricerca per targa dalla home (spazi e trattini non contano); pagina della tessera con litri
utili, litri mancanti, bonus dati/maturati, elenco righe e bonus; creazione della tessera se non esiste
(numero prestampato facoltativo); modulo per inserire più righe insieme, con foglio e riga proposti in automatico;
funzione SQL `aggiungi_rifornimenti` che salva tutto o niente e scrive nel registro.

**Test che devono passare:**
- [x] Più righe salvate insieme, a nome di chi le inserisce, con traccia nel registro
- [x] Tutto o niente: una riga sbagliata blocca anche le altre
- [x] Doppio tocco su Salva non duplica (pulsante disattivato durante il salvataggio + blocco nel database)
- [x] Riga già presente rifiutata, anche in mezzo ad altre righe nuove
- [x] Errori indicati sulla riga esatta del modulo (data futura, litri a zero, riga ripetuta, già registrata)
- [x] Una riga annullata si può reinserire corretta
- [x] Anonimi e account disattivati non inseriscono nulla; massimo 30 righe per volta
- [x] La pagina segnala se il calcolo dell'app e quello del database non coincidono

**Da provare con il vero Supabase:** ricerca, creazione tessera, inserimento e messaggi d'errore dal telefono.

## Fase 3 · Foto e lettura Gemini ✅ (manca la misura su tessere vere)

**Costruito:** pulsante "Fotografa la tessera" nella pagina della tessera; foto ridotta nel telefono (lato
massimo 1600 px, sotto 900 KB); controllo che sia davvero un'immagine (dai primi byte); chiamata a Gemini con
istruzioni fisse e risposta JSON a schema fisso; controllo della risposta; righe nuove proposte nel modulo,
con avvisi gialli sulle righe incerte, senza timbro o con valori fuori regola; righe già registrate saltate;
conferma obbligatoria se la targa sulla foto è diversa; foto mai salvata (resta solo nel telefono per il
confronto); ogni lettura annotata nel registro; modello cambiabile con `GEMINI_MODEL`.

**Test che devono passare:**
- [x] Righe lette proposte con litri all'italiana; righe già registrate saltate; righe annullate riproposte
- [x] Targa diversa o illeggibile → avviso e conferma obbligatoria prima di salvare
- [x] Righe incerte, senza timbro, con litri oltre 150 o data futura → proposte con avviso, mai scartate in silenzio
- [x] Risposta fuori schema, non JSON o vuota → messaggio e si prosegue a mano
- [x] Quota finita, chiave errata, rete assente, attesa troppo lunga → messaggio specifico e si prosegue a mano
- [x] La chiave va nell'intestazione, mai nell'indirizzo; senza chiave non parte nessuna chiamata
- [x] File che non sono immagini rifiutati anche se si chiamano .jpg
- [x] La chiave Gemini non finisce nel codice del browser
- [ ] **30–50 tessere vere** con risultato atteso: `npm run valuta-lettura` (servono le foto)

## Fase 4 · Controlli e conferma ✅

**Costruito:** controlli di coerenza ricalcolati mentre si scrive, sia a mano sia dopo la foto (avvisi gialli,
mai blocchi): data che torna indietro rispetto alla riga precedente, riga identica alla precedente, righe
saltate tra l'ultima registrata e le nuove, data prima dell'inizio campagna (quando sarà fissato in
`INIZIO_CAMPAGNA`). Con la foto: righe già registrate che sulla scheda hanno litri o data diversi → riquadro
rosso, e segnalazione salvata nel registro ("⚠ riga registrata diversa sulla scheda" nel pannello del titolare).
Dalla Fase 3: righe già registrate saltate, targa diversa con conferma obbligatoria, timbro mancante segnalato.

**Test che devono passare:**
- [x] Stessa scheda caricata due volte → zero righe nuove
- [x] Riga già registrata modificata a penna (litri o data) → segnalata e salvata nel registro; righe incerte non segnalate
- [x] Date all'indietro, righe doppie, righe saltate e date prima della campagna → avviso sulla riga giusta
- [x] Righe annullate e reinserite non risultano "saltate"; i fogli sono indipendenti
- [x] Niente si salva senza che il dipendente prema Salva (e spunti la conferma se la targa è diversa)

**Da decidere:** data di inizio campagna (`INIZIO_CAMPAGNA` in `src/lib/dominio/regole.ts`).

## Fase 5 · Registro premi ✅

**Costruito:** pulsante "Premio dato: 5 €" nella pagina della tessera (verde quando il cliente ha 500 litri);
sotto i 500 litri il dipendente può comunque dare il premio ma deve spuntare una conferma, e il premio resta
segnato "sotto soglia" (nell'elenco e nel registro); funzione SQL `registra_premio` che registra premio e attività
insieme; un premio senza litri da azzerare viene rifiutato; due premi contemporanei sulla stessa tessera: il
secondo aspetta e viene rifiutato; il titolare può annullare righe e premi dalla pagina della tessera, con motivo.

**Test che devono passare:**
- [x] Premio registrato: litri azzerati, nome di chi l'ha dato, voce nel registro
- [x] Doppio tocco: il secondo premio è rifiutato ("premio già registrato?")
- [x] Due premi nello stesso istante: ne passa uno solo (verificato togliendo il blocco: il test diventa rosso)
- [x] Premio sotto i 500 litri: solo con conferma (ricontrollata sul server) e segnato nel registro
- [x] Anonimi, account disattivati, tessere disattivate: niente premio
- [x] Annullamento solo del titolare, con motivo di almeno 3 caratteri; i litri tornano disponibili

## Fase 6 · Ricerca e pannello ✅

**Costruito:** ricerca dalla home anche con una parte della targa (se la targa esiste esatta si apre subito,
altrimenti elenco delle tessere che la contengono); pannello del titolare con totali della campagna (tessere,
litri, premi ed euro, clienti da premiare, premi sotto soglia o annullati), link alla tessera nelle attività;
elenco clienti ordinabile e filtro "solo da premiare"; export CSV per Excel di clienti, rifornimenti e premi
(separatore ";", virgola decimale, accenti corretti, protezione dalle formule); disattiva/riattiva personale;
cambio password per tutti (con verifica della password attuale).

**Test che devono passare:**
- [x] Ricerca parziale normalizzata come le targhe; niente caratteri speciali nella ricerca
- [x] Totali della campagna corretti (litri in centesimi, premi validi, sotto soglia, annullati)
- [x] Chi ha diritto al premio è sempre in cima all'elenco
- [x] CSV apribile in Excel italiano; formule neutralizzate; testi con ";" e a capo gestiti
- [x] Ultimo rifornimento calcolato solo sulle righe valide; anonimi e disattivati non vedono l'elenco
- [x] Export e pagine del titolare: per chi non è titolare l'indirizzo non esiste
- [x] Password nuova: almeno 10 caratteri, non banale, ripetuta uguale, diversa dalla vecchia
- [ ] Dal telefono una targa si trova in un paio di secondi (da provare con i dati veri)

## Correzione ed eliminazione delle tessere ✅

**Costruito:** migrazione 0009 (`correggi_tessera`, `elimina_tessera`, archivio `tessere_eliminate`, nota nella
vista di riepilogo); "Correggi tessera" ed "Elimina tessera" nella pagina della tessera; tessere eliminate e
correzioni nel pannello del titolare; archivio incluso in backup e ripristino; controllo in `controlla-database`.

**Test che devono passare:**
- [x] Tessera vuota: la corregge o la elimina anche un dipendente; con righe o premi (anche annullati) solo il titolare
- [x] Correggendo la targa righe e saldo restano sulla tessera; la vecchia targa torna libera
- [x] Rifiutate: targa già usata, targa non valida, numero già assegnato, nessuna modifica, motivo mancante
- [x] Anonimi, account disattivati e titolare senza codice: niente correzioni né eliminazioni
- [x] Eliminazione: copia completa nell'archivio, voce nel registro; l'archivio non si modifica né si cancella
- [x] Modifiche e cancellazioni dirette restano vietate a tutti, anche impostando a mano il permesso interno
- [x] Per eliminare si riscrive la targa; ripristino da backup con l'archivio
- [ ] Provata dal telefono dopo aver eseguito la migrazione 0009 su Supabase

## Fase 7 · Collaudo e lancio (in corso)

**Costruito:** `npm run backup` (tutte le tabelle + account, con impronte SHA-256) che si controlla da solo
ricalcolando i saldi; `npm run ripristina` + `ripristino.sql` per ricostruire tutto su un progetto nuovo; app
installabile sul telefono (icona e schermo intero); pubblicazione su Netlify (`netlify.toml`); guide per Netlify e per il collaudo;
bozza di informativa per i clienti.

**Test che devono passare:**
- [x] Ripristino completo in un database nuovo: stessi dati, date, autori, annullamenti e saldi
- [x] Dopo il ripristino le regole sono di nuovo attive e i numeri progressivi ripartono correttamente
- [x] Il ripristino rifiuta un database che contiene già dati
- [x] Il controllo del backup scopre saldi diversi e tessere mancanti
- [ ] Settimana in parallelo con il registro di carta senza differenze (sul campo)
- [ ] 5–10 schede vere lette con `npm run valuta-lettura`
- [ ] Prova di ripristino su un secondo progetto Supabase
