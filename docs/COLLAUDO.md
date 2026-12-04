# Collaudo prima del lancio

## Prima settimana: app e registro di carta in parallelo

Obiettivo: verificare su clienti veri che l'app dia gli stessi numeri di un conteggio fatto a mano.

1. Scegli 10–15 clienti abituali. Per loro, oltre all'app, annota su un quaderno: targa, data, litri di ogni rifornimento.
2. Ogni sera (5 minuti): **Pannello del titolare → Scarica rifornimenti** e confronta con il quaderno.
3. A fine settimana, per ogni targa del quaderno: **litri raccolti** e **premi** nell'app devono coincidere con la
   somma fatta a mano. Ogni differenza va capita (riga saltata? letta male? inserita due volte?) prima del lancio.

## Lettura delle schede vere

1. Compila 5–10 schede vere al banco, come farebbe un operatore.
2. Fotografale con il telefono e mettile in `prove-tessere/` con il risultato giusto in un `.json`
   (formato in `scripts/valuta-lettura.mts`).
3. `npm run valuta-lettura`. Se una parte sbaglia spesso (es. le date), si correggono le istruzioni o il modello.

## Backup

- `npm run backup` dal computer del titolare: crea `backup/AAAA-MM-GG_HHMM/` e controlla subito che dal backup si
  riottengano gli stessi saldi del database. **Almeno una volta a settimana** e a fine campagna.
- Copia la cartella `backup/` su una chiavetta o su un disco esterno: contiene targhe ed email, non va su GitHub
  né su servizi pubblici.
- Prova di ripristino (una volta, prima del lancio): crea un secondo progetto Supabase gratuito, esegui le
  migrazioni, metti le sue chiavi in `.env.local`, `npm run ripristina -- backup/<cartella>`, esegui il
  `ripristino.sql` generato, `npm run controlla-database`. Poi rimetti in `.env.local` le chiavi del progetto vero.
  La stessa procedura, dati inclusi, è verificata a ogni modifica dai test automatici (`tests/db/ripristino.test.ts`).

## Lista finale prima del lancio

- [ ] Data di inizio campagna impostata (`INIZIO_CAMPAGNA` in `src/lib/dominio/regole.ts`)
- [ ] Scheda definitiva stampata (consigliato: righe numerate 1–15, targa in alto in caselle)
- [ ] Informativa privacy al banco e/o sulla scheda (bozza in `docs/INFORMATIVA.md`, da far verificare)
- [ ] App online su Netlify, provata dal telefono, aggiunta alla schermata Home dei dipendenti
- [ ] Account dei dipendenti creati, password provvisorie cambiate
- [ ] Settimana in parallelo senza differenze
- [ ] Primo backup fatto e prova di ripristino riuscita
