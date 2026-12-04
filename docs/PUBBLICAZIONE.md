# Mettere l'app online (Netlify, gratuito)

**Perché Netlify e non Vercel:** il piano gratuito di Vercel (Hobby) è solo per uso personale e non commerciale;
un'app usata da un'azienda per il suo lavoro richiede Vercel Pro (circa 20 $ al mese). Il piano gratuito di Netlify
consente l'uso commerciale. Il codice funziona su entrambi: se un giorno si passa a Vercel Pro, basta importare il
repository lì.

Da fare una volta. Dopo, ogni `git push` su `main` aggiorna l'app da sola.

## 1. Collega il repository

1. Vai su https://app.netlify.com ed entra (con lo stesso account Google che usi già).
2. **Add new project → Import an existing project → GitHub**.
3. Se `campagna-gpl` non compare nell'elenco: **Configure the Netlify app on GitHub** → dai accesso al repository
   `campagna-gpl` → torna su Netlify.
4. Scegli `campagna-gpl`. Le impostazioni di build le legge da `netlify.toml` (non cambiare nulla).
5. **Project name:** `campagna-gpl-taz` (diventa l'indirizzo `https://campagna-gpl-taz.netlify.app`).

## 2. Variabili d'ambiente

Nella stessa pagina, **Add environment variables** (oppure dopo: Project configuration → Environment variables):

| Key | Value | Note |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | come in `.env.local` | |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | come in `.env.local` | inizia con `sb_publishable_` |
| `GEMINI_API_KEY` | come in `.env.local` | spunta **Contains secret values** |

**Non** inserire `SUPABASE_SECRET_KEY`: all'app online non serve.

Premi **Deploy**. La prima build richiede 2–4 minuti.

## 3. Impostazioni consigliate (una volta)

- **Project configuration → Build & deploy → Continuous deployment → Deploy Previews: Off.** Le anteprime
  consumano crediti del piano gratuito e qui non servono.
- **Regione delle funzioni:** sul piano gratuito Netlify esegue il server negli Stati Uniti (Ohio) e non si può
  cambiare (serve il piano Pro). Il database è a Francoforte: ogni lettura attraversa l'oceano (circa 0,1 s).
  L'app è scritta per fare meno letture possibile in fila; vedi sotto "Velocità".
- Se cambi una variabile d'ambiente: **Deploys → Trigger deploy → Deploy project**. Le variabili valgono solo dalla
  build successiva.

## 4. Prova

1. Apri l'indirizzo dal telefono, accedi, cerca una targa, fai una foto di prova.
2. Sul telefono: menu del browser → **Aggiungi a schermata Home**: icona e schermo intero.
3. Dai l'indirizzo ai dipendenti con i loro account (`npm run crea-utente`) e chiedi di cambiare subito la
   password provvisoria (link **Cambia password** nella home).

## Note sui piani gratuiti

- **Netlify** usa crediti mensili: le visite di pochi dipendenti consumano pochissimo; ogni pubblicazione ne
  consuma un po', quindi meglio raggruppare le modifiche.
- **Supabase** mette in pausa i progetti gratuiti dopo circa una settimana senza accessi. Durante la campagna non
  succede; dopo, si riattiva dal pannello.
- **Gemini** gratuito ha limiti al minuto e al giorno: se scattano, l'app lo dice e si inserisce a mano.

## Velocità

- **Primo accesso lento:** dopo qualche minuto senza visite Netlify spegne il server e la visita successiva aspetta
  1–5 secondi. La funzione programmata `netlify/functions/tieni-caldo.mts` chiama `/salute` ogni 5 minuti dalle 6
  alle 22 (ora italiana, ora solare) per tenerlo pronto. Puoi vederla in **Logs → Functions → tieni-caldo**.
- **Controllo veloce:** `https://<tuo-sito>.netlify.app/salute` deve rispondere `ok`.
- **Migliorare ancora:** spostare il database Supabase negli Stati Uniti (regione **East US – Ohio**), vicino al
  server Netlify. Si fa creando un nuovo progetto Supabase e ripristinando il backup (`npm run backup`,
  `npm run ripristina`). Va aggiornata l'informativa (dati conservati negli USA) e va deciso dal titolare.
