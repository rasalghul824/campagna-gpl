# Mettere l'app online (Vercel, gratuito)

Da fare una volta. Dopo, ogni `git push` su `main` aggiorna l'app da solo (solo se i controlli su GitHub sono verdi
conviene usarla: controlla la spunta verde nella pagina del repository).

## 1. Importa il progetto

1. Vai su https://vercel.com ed entra con GitHub.
2. **Add New… → Project** → scegli il repository `campagna-gpl` → **Import**.
3. Framework: Next.js (lo riconosce da solo). Non cambiare i comandi di build.

## 2. Variabili d'ambiente (Environment Variables)

| Nome | Valore | Note |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | come in `.env.local` | |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | come in `.env.local` | inizia con `sb_publishable_` |
| `GEMINI_API_KEY` | come in `.env.local` | |
| `GEMINI_MODEL` | (vuoto) | solo se l'hai cambiato |

**Non** inserire `SUPABASE_SECRET_KEY`: all'app online non serve, e meno posti hanno la chiave segreta meglio è.

Premi **Deploy**. Dopo un paio di minuti avrai un indirizzo tipo `https://campagna-gpl.vercel.app`.

Il server gira a Francoforte (`vercel.json` → `fra1`), vicino a Supabase: risposte più veloci e dati in Europa.

## 3. Prova

1. Apri l'indirizzo dal telefono, accedi, cerca una targa, fai una foto di prova.
2. Sul telefono: menu del browser → **Aggiungi a schermata Home**. L'app avrà la sua icona e si aprirà a tutto schermo.
3. Dai l'indirizzo ai dipendenti con i loro account (`npm run crea-utente`) e chiedi di cambiare subito la password
   provvisoria (link **Cambia password** nella home).

## Note sul piano gratuito

- **Supabase** mette in pausa i progetti gratuiti dopo circa una settimana senza nessun accesso. Durante la campagna
  l'app si usa ogni giorno, quindi non succede; dopo, se si ferma, si riattiva dal pannello di Supabase.
- **Gemini** gratuito ha un limite di letture al minuto e al giorno: con 100–200 schede al giorno ci si sta. Se il
  limite scatta, l'app lo dice e si inserisce a mano.
