/**
 * Controlla che sul database Supabase siano state applicate tutte le migrazioni.
 *
 *   npm run controlla-database
 *
 * Usa la chiave segreta di .env.local e non modifica nulla: fa solo letture
 * e chiamate che vengono rifiutate prima di scrivere.
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const chiave = process.env.SUPABASE_SECRET_KEY;
if (!url || !chiave) {
  console.error("\n✗ Servono NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY in .env.local\n");
  process.exit(1);
}

const db = createClient(url, chiave, { auth: { autoRefreshToken: false, persistSession: false } });
let errori = 0;
const ok = (m: string) => console.log(`  ✓ ${m}`);
const ko = (m: string, rimedio: string) => {
  console.log(`  ✗ ${m}\n    → ${rimedio}`);
  errori++;
};
const esegui = (file: string) => `esegui ${file} nell'SQL Editor di Supabase`;

type Err = { code?: string; message: string } | null;
const nonTrovata = (e: Err) =>
  !!e && (e.code === "PGRST202" || e.code === "42883" || e.code === "PGRST205" || e.code === "42P01" || /could not find|does not exist/i.test(e.message));

console.log("\nControllo database\n");

// 0001 · fondamenta
{
  const { error } = await db.from("profili").select("id, ruolo, attivo").limit(1);
  if (nonTrovata(error)) ko("Tabella profili assente", esegui("20261204000001_fondamenta.sql"));
  else if (error) ko(`Profili: ${error.message}`, "controlla URL e chiave segreta");
  else ok("0001 fondamenta (profili, registro)");
}

// 0002 · tessere e rifornimenti
{
  const { error } = await db.from("rifornimenti").select("id, foglio, riga").limit(1);
  if (nonTrovata(error)) ko("Tabella rifornimenti assente", esegui("20261204000002_tessere_rifornimenti.sql"));
  else if (error) ko(`Rifornimenti: ${error.message}`, "riprova");
  else ok("0002 tessere, rifornimenti, bonus");
}

// 0003 · inserimento righe (la funzione esiste se risponde con un rifiuto, non con "non trovata")
{
  const { error } = await db.rpc("aggiungi_rifornimenti", { p_tessera_id: 0, p_righe: [], p_origine: "manuale" });
  if (nonTrovata(error)) ko("Funzione aggiungi_rifornimenti assente", esegui("20261204000003_inserimento_righe.sql"));
  else ok("0003 inserimento righe");
}

// 0004 · soglia 500 litri
{
  const { data, error } = await db.rpc("soglia_litri");
  if (error) ko(`soglia_litri: ${error.message}`, esegui("20261204000002_tessere_rifornimenti.sql"));
  else if (Number(data) !== 500) ko(`Soglia a ${data} litri invece di 500`, esegui("20261204000004_soglia_500_litri.sql"));
  else ok("0004 soglia 500 litri");
}

// 0005 · azzeramento dopo il premio
{
  const { error } = await db.from("riepilogo_tessere").select("diritto_bonus").limit(1);
  if (error) ko("Vista riepilogo senza azzeramento", esegui("20261204000005_azzeramento_dopo_bonus.sql"));
  else ok("0005 azzeramento dopo il premio");
}

// 0006 · premio sicuro
{
  const { error } = await db.rpc("registra_premio", { p_tessera_id: 0 });
  if (nonTrovata(error)) ko("Funzione registra_premio assente", esegui("20261204000006_premio_sicuro.sql"));
  else ok("0006 registrazione dei premi");
}

// 0007 · ricerca e pannello
{
  const { error } = await db.from("riepilogo_tessere").select("ultimo_rifornimento, ultimo_premio").limit(1);
  if (error) ko("Vista riepilogo senza date per l'elenco clienti", esegui("20261204000007_ricerca_e_pannello.sql"));
  else ok("0007 ricerca e pannello");
}

// 0008 · verifica in due passaggi del titolare
{
  const { error } = await db.rpc("titolare_con_verifica");
  if (error) ko("Verifica in due passaggi del titolare non attiva", esegui("20261205000008_titolare_verifica_due_passaggi.sql"));
  else ok("0008 verifica in due passaggi obbligatoria per il titolare");
}

// 0009 · correzione ed eliminazione delle tessere (la funzione risponde con un rifiuto: con la
// chiave segreta non c'è un utente del personale, quindi non tocca nulla)
{
  const { error } = await db.rpc("elimina_tessera", { p_id: 0, p_motivo: "controllo" });
  const archivio = await db.from("tessere_eliminate").select("id").limit(1);
  if (nonTrovata(error) || archivio.error) {
    ko("Correzione ed eliminazione delle tessere non disponibili", esegui("20261214000009_correzione_tessere.sql"));
  } else ok("0009 correzione ed eliminazione delle tessere");
}

// Registrazioni pubbliche: devono essere chiuse (gli account li crea solo il titolare).
{
  const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: chiave } }).catch(() => null);
  const impostazioni = r?.ok ? ((await r.json()) as { disable_signup?: boolean }) : null;
  if (!impostazioni) console.log("  · Impossibile leggere le impostazioni di accesso di Supabase");
  else if (impostazioni.disable_signup) ok("Registrazioni pubbliche chiuse");
  else
    ko(
      "Registrazioni pubbliche aperte: chiunque può creare un account (anche se poi non entra)",
      "Supabase → Authentication → Sign In / Providers → disattiva «Allow new users to sign up» → Save",
    );
}

// Account
{
  const { data, error } = await db.from("profili").select("ruolo, attivo");
  if (!error && data) {
    const titolari = data.filter((p) => p.ruolo === "titolare" && p.attivo).length;
    if (titolari === 0) ko("Nessun titolare attivo", "npm run crea-utente -- --email … --nome … --ruolo titolare");
    else ok(`${titolari} titolare/i e ${data.filter((p) => p.ruolo === "dipendente" && p.attivo).length} dipendente/i attivi`);
  }
}

console.log(errori ? `\n${errori} problema/i da sistemare.\n` : "\nDatabase a posto.\n");
process.exit(errori ? 1 : 0);
