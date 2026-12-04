# Dove mettere le chiavi

Le chiavi (Gemini, Supabase) vanno in **un solo file**: `.env.local`, nella **cartella principale del
progetto**, accanto a `package.json`. Non in questa cartella: Next.js e Netlify leggono le chiavi solo da lì.

```
campagna-gpl/
├── .env.example        ← modello (è su GitHub, senza chiavi vere)
├── .env.local          ← LE TUE CHIAVI (lo crei tu, NON va mai su GitHub)
├── package.json
├── configurazione/
│   └── LEGGIMI.md      ← questa guida
└── …
```

## 1. Crea il file

**Con VS Code (consigliato su Windows):** apri la cartella del progetto, tasto destro su `.env.example`
→ *Copy*, poi *Paste*, e rinomina la copia in `.env.local`.

**Con il Prompt dei comandi**, dalla cartella del progetto:

```bat
copy .env.example .env.local
```

> Esplora file di Windows a volte aggiunge `.txt` senza dirlo (`.env.local.txt`): per questo meglio VS Code.

> ⚠️ **Non scrivere le chiavi in `.env.example`.** È il modello pubblico: finisce su GitHub.
> Le chiavi vanno solo in `.env.local`.

## 2. Inserisci le chiavi

Apri `.env.local` e scrivi ogni chiave **dopo l'uguale, senza spazi e senza virgolette**:

```
GEMINI_API_KEY=AQ.Ab8...la-tua-chiave...   (oppure AIzaSy..., dipende dall'account)
```

| Riga | Dove la trovi | Va anche su Netlify? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → pulsante **Connect** | Sì |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API Keys | Sì |
| `SUPABASE_SECRET_KEY` | Supabase → Project Settings → API Keys (*secret*) | **No, mai** |
| `GEMINI_API_KEY` | aistudio.google.com/apikey | Sì (dalla Fase 3) |
| `GEMINI_MODEL` | Facoltativo: lascia vuoto (usa `gemini-3.5-flash-lite`) | Solo se lo cambi |

## 3. Controlla

```bash
npm install                          # solo la prima volta
npm run controlla-config             # controlla il file senza mostrare le chiavi
npm run controlla-config -- --prova-gemini   # prova anche che la chiave Gemini funzioni
```

## Protezione dei commit (una volta sola)

```bash
git config core.hooksPath .githooks
```

Da quel momento un commit che contiene `.env.local` o una chiave vera viene bloccato prima di partire.

## Regole

- `.env.local` è già escluso da GitHub (`.gitignore`): `git status` non deve mai mostrarlo.
- Non incollare le chiavi in chat, email o messaggi.
- Se una chiave finisce dove non doveva: cancellala e creane una nuova
  (Gemini: aistudio.google.com/apikey · Supabase: Project Settings → API Keys).
