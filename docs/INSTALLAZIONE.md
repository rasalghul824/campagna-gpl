# Messa in funzione

Da fare una volta sola. Servono un account Supabase e uno Vercel (entrambi gratuiti).

## 1. Progetto Supabase

1. Su https://supabase.com crea un progetto (regione: **Europe – Frankfurt** o la più vicina).
2. **SQL Editor** → esegui **in ordine**, uno alla volta, i file della cartella `supabase/migrations/`
   (incolla il contenuto → *Run*): prima `…0001_fondamenta.sql`, poi `…0002_tessere_rifornimenti.sql`.
3. **Authentication → Sign In / Providers → Email**: lascia attivo l'accesso con email e password.
4. **Authentication → Sign In / Providers**: **disattiva "Allow new users to sign up"**. Gli account li crei solo tu.
5. **Project Settings → API Keys**: copia URL, chiave *publishable* e chiave *secret*.

## 2. Configurazione locale

```bash
cp .env.example .env.local   # poi inserisci i valori copiati
npm install
npm run crea-utente -- --email tua@email.it --nome "Il tuo nome" --ruolo titolare
npm run crea-utente -- --email dipendente@email.it --nome "Mario" --ruolo dipendente
npm run dev                  # apri http://localhost:3000
```

Lo script stampa una password provvisoria: consegnala di persona.

## 3. Pubblicazione su Vercel

1. Su https://vercel.com importa il repository da GitHub.
2. Variabili d'ambiente: **solo** `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
   La chiave segreta **non** va su Vercel (servirà `GEMINI_API_KEY` dalla Fase 3).
3. *Deploy*.

## 4. Gestione del personale

- Nuovo dipendente: `npm run crea-utente -- …`
- Dipendente che lascia: dal pannello Supabase → *Table Editor* → `profili` → `attivo = false`
  (dalla Fase 6 lo farai dal pannello del titolare). Perde subito l'accesso, il suo nome resta nel registro.
