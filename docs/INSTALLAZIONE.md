# Messa in funzione

Da fare una volta sola. Servono un account Supabase e uno Netlify (entrambi gratuiti).

## 1. Progetto Supabase

1. Su https://supabase.com crea un progetto (regione: **Europe – Frankfurt** o la più vicina).
2. **SQL Editor** → esegui **in ordine**, uno alla volta, i file della cartella `supabase/migrations/`
   (incolla il contenuto → *Run*): `…0001_fondamenta.sql`, `…0002_tessere_rifornimenti.sql`, `…0003_inserimento_righe.sql`,
   `…0004_soglia_500_litri.sql`, `…0005_azzeramento_dopo_bonus.sql`, `…0006_premio_sicuro.sql`, `…0007_ricerca_e_pannello.sql`.
   `npm run controlla-database` dice quali risultano applicati.
   Ogni volta che arriva una migrazione nuova, si esegue solo quella nuova.
3. **Authentication → Sign In / Providers → Email**: lascia attivo l'accesso con email e password.
4. **Authentication → Sign In / Providers**: **disattiva "Allow new users to sign up"**. Gli account li crei solo tu.
5. **Project Settings → API Keys**: copia la chiave *publishable* (`sb_publishable_…`) e la chiave *secret*
   (`sb_secret_…`, va "rivelata" con un clic). Se vedi solo `anon`/`service_role`, premi **Create new API keys**.
6. L'URL del progetto lo trovi con il pulsante **Connect** in alto (è del tipo `https://xxxx.supabase.co`).

## 2. Configurazione locale

```bash
cp .env.example .env.local   # poi inserisci i valori copiati
npm install
npm run crea-utente -- --email tua@email.it --nome "Il tuo nome" --ruolo titolare
npm run crea-utente -- --email dipendente@email.it --nome "Mario" --ruolo dipendente
npm run dev                  # apri http://localhost:3000
```

Lo script stampa una password provvisoria: consegnala di persona.

## 3. Pubblicazione

Vedi [`PUBBLICAZIONE.md`](PUBBLICAZIONE.md) (Netlify, gratuito anche per uso commerciale).

## 4. Chiave Gemini (serve dalla Fase 3)

1. Vai su https://aistudio.google.com/apikey con un account Google (serve avere almeno 18 anni).
2. **Create API key** → scegli o crea un progetto → copia la chiave (`AIza…`).
3. Mettila come `GEMINI_API_KEY` in `.env.local` e, dalla Fase 3, anche su Netlify.
4. Non attivare la fatturazione se vuoi restare sul piano gratuito.

**Attenzione privacy:** sul piano gratuito Google può usare i dati inviati per migliorare i suoi prodotti e
le sue condizioni chiedono di non inviare dati personali. La targa è un dato personale: valuta il piano a
pagamento (con i nostri volumi costa pochi centesimi o euro al mese) oppure scrivilo nell'informativa ai clienti.

## 5. Gestione del personale

- Nuovo dipendente: `npm run crea-utente -- …`
- Dipendente che lascia: **Pannello del titolare → Personale → Disattiva**. Perde subito l'accesso,
  il suo nome resta nel registro. Si può riattivare con lo stesso pulsante.
- Ognuno cambia la propria password da **Cambia password** nella home (consigliato al primo accesso).

## 6. Sicurezza degli accessi

- **Registrazioni pubbliche chiuse.** Supabase → Authentication → Sign In / Providers → disattiva
  «Allow new users to sign up» → Save. Gli account li crea solo il titolare con `npm run crea-utente`.
  `npm run controlla-database` segnala se sono ancora aperte.
- **Verifica in due passaggi del titolare** (migrazione 0008). Oltre alla password serve il codice a 6
  cifre di un'app di autenticazione (Google Authenticator, Microsoft Authenticator). Al primo accesso dopo
  la migrazione l'app mostra un QR da inquadrare. Senza codice l'account del titolare non può fare nulla:
  lo impone il database, non solo l'app. In Supabase → Authentication → Multi-Factor, «TOTP» deve essere
  attivo (lo è di base). I dipendenti non cambiano.
- **Telefono del titolare perso:** dal computer `npm run azzera-verifica -- --email titolare@…`, poi
  accedere e configurare di nuovo; meglio cambiare anche la password.
- **Uscita automatica** dopo 20 minuti senza usare l'app (anche a telefono spento o pagina chiusa: decide
  il server). Il limite è `MINUTI_INATTIVITA` in `src/lib/instradamento.ts`.
- **Protezioni nel browser:** sessione in cookie `httpOnly` (illeggibili da JavaScript) e regole di sicurezza
  dei contenuti (CSP) in `next.config.ts`: la pagina carica e contatta solo questo sito.
