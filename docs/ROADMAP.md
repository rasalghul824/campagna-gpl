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

## Fase 1 · Dati e calcolo litri

**Costruire:** tabelle tessere (targa normalizzata, numero tessera), rifornimenti (numero riga, data, litri),
bonus dati; calcolo dei litri dall'ultimo bonus come funzione isolata.

**Test:** somma corretta su 599 / 600 / 1.250 L; litri a zero, negativi o oltre il serbatoio rifiutati;
ricalcolo ripetuto con lo stesso risultato; targa normalizzata (AB 123 CD → AB123CD); una targa = una tessera attiva.

## Fase 2 · Inserimento a mano

**Costruire:** ricerca della targa, aggiunta righe, salvataggio. Funziona senza AI: è anche il piano B.

**Test:** doppio tocco su Salva non duplica; riga già presente rifiutata; salvataggio tutto-o-niente.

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
