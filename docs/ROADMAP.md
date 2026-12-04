# Piano di sviluppo

Ogni fase ha i suoi test: si passa alla successiva solo quando sono tutti verdi.
L'app è un **registro di controllo**: il bonus da 5 € ogni 600 litri lo decide il dipendente,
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

**Regola del saldo:** litri disponibili = litri validi − 600 × bonus dati. I litri oltre i 600 restano
al cliente; una riga inserita in ritardo conta comunque.

**Test che devono passare:**
- [x] 599 L → nessun bonus; 600 L → uno; 1.250 L → due con 50 L di resto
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

## Fase 3 · Foto e lettura Gemini

**Costruire:** foto compressa sul telefono, invio al server, Gemini restituisce JSON a schema fisso,
validazione dei campi; foto cancellata dopo la conferma.

**Test:** 30–50 tessere vere con risultato atteso (si misura l'errore); foto storta, scura, sfocata;
quota finita o JSON errato → si passa al modulo manuale.

## Fase 4 · Controlli e conferma

**Costruire:** confronto con le righe già salvate (solo le nuove); avvisi su targa diversa, data futura o
fuori campagna, timbro assente (avviso, non blocco).

**Test:** stessa tessera caricata due volte → zero righe nuove; riga vecchia modificata a penna → segnalata;
niente si salva senza conferma.

## Fase 5 · Registro bonus dati

**Costruire:** pulsante "Bonus dato" (i litri ripartono da lì); avviso se i litri non arrivano a 600, ma
decide il dipendente; correzioni solo dal titolare come storno.

**Test:** bonus segnato due volte → il secondo è segnalato; litri dall'ultimo bonus sempre giusti; ogni bonus
ha data e nome di chi l'ha dato.

## Fase 6 · Ricerca e pannello

**Costruire:** ricerca veloce per targa (anche parziale), scheda cliente, elenco clienti, export CSV,
cambio password per gli utenti.

**Test:** una targa si trova in un paio di secondi dal telefono; totali uguali alla somma a mano su un campione;
CSV apribile in Excel.

## Fase 7 · Collaudo e lancio

**Costruire:** una settimana in parallelo con un registro cartaceo; prova di ripristino da backup; lancio.

**Test:** registro cartaceo e sistema coincidono per ogni targa; il ripristino funziona.
