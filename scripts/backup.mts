/**
 * Copia di sicurezza di tutti i dati della campagna sul computer del titolare.
 *
 *   npm run backup
 *
 * Scrive backup/AAAA-MM-GG_HHMM/ con un file JSON per tabella e un riepilogo
 * (conteggi e impronte SHA-256). Subito dopo controlla il backup ricalcolando
 * i saldi di ogni tessera e confrontandoli con il database.
 * La cartella backup/ è esclusa da GitHub: contiene targhe ed email.
 * Usa la chiave segreta: solo dal computer del titolare.
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { confrontaBackup, type SaldoLive, type TabelleBackup } from "../src/lib/dominio/backup";
import { TABELLE_RIPRISTINO } from "../src/lib/dominio/ripristino";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const chiave = process.env.SUPABASE_SECRET_KEY;
if (!url || !chiave) {
  console.error("\n✗ Servono NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY in .env.local\n");
  process.exit(1);
}
const db = createClient(url, chiave, { auth: { autoRefreshToken: false, persistSession: false } });

async function tutta(tabella: string): Promise<Record<string, unknown>[]> {
  const righe: Record<string, unknown>[] = [];
  for (let da = 0; ; da += 1000) {
    const { data, error } = await db.from(tabella).select("*").order("id").range(da, da + 999);
    if (error) throw new Error(`${tabella}: ${error.message}`);
    righe.push(...(data ?? []));
    if (!data || data.length < 1000) return righe;
  }
}

const adesso = new Date();
const nome = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Rome",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
})
  .format(adesso)
  .replace(" ", "_")
  .replace(":", "");
const cartella = join(process.cwd(), "backup", nome);
mkdirSync(cartella, { recursive: true });

console.log(`\nBackup in backup/${nome}\n`);
const riepilogo: Record<string, { righe: number; sha256: string }> = {};
const dati: Record<string, Record<string, unknown>[]> = {};

for (const tabella of TABELLE_RIPRISTINO) {
  const righe = await tutta(tabella);
  dati[tabella] = righe;
  const testo = JSON.stringify(righe, null, 1);
  writeFileSync(join(cartella, `${tabella}.json`), testo);
  riepilogo[tabella] = { righe: righe.length, sha256: createHash("sha256").update(testo).digest("hex") };
  console.log(`  ✓ ${tabella}: ${righe.length} righe`);
}

// Email degli account (servono per ricreare gli accessi in caso di ripristino).
const utenti: { id: string; email?: string }[] = [];
for (let pagina = 1; ; pagina++) {
  const { data, error } = await db.auth.admin.listUsers({ page: pagina, perPage: 1000 });
  if (error) throw new Error(`account: ${error.message}`);
  utenti.push(...data.users.map((u) => ({ id: u.id, email: u.email })));
  if (data.users.length < 1000) break;
}
writeFileSync(join(cartella, "account.json"), JSON.stringify(utenti, null, 1));
console.log(`  ✓ account: ${utenti.length}`);

writeFileSync(join(cartella, "riepilogo.json"), JSON.stringify({ creato_il: adesso.toISOString(), tabelle: riepilogo }, null, 2));

// Controllo: dal backup si devono riottenere gli stessi saldi del database.
const { data: live, error } = await db.from("riepilogo_tessere").select("id, targa, litri_totali, litri_disponibili, bonus_dati");
if (error) throw new Error(`riepilogo: ${error.message}`);
const esito = confrontaBackup(dati as unknown as TabelleBackup, (live ?? []) as SaldoLive[]);

if (esito.differenze.length || esito.mancanti.length) {
  console.log("\n✗ Il backup non corrisponde al database (forse è cambiato qualcosa durante la copia: rilancia):");
  for (const d of [...esito.differenze, ...esito.mancanti.map((t) => `${t}: tessera assente dal backup`)]) console.log(`    ${d}`);
  process.exit(1);
}
console.log(`\n✓ Backup controllato: i saldi di ${esito.tessereControllate} tessere coincidono con il database.\n`);
