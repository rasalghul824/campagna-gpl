/**
 * Ripristino di un backup su un progetto Supabase NUOVO.
 *
 *   npm run ripristina -- backup/2026-12-04_1930
 *
 * Prima: crea il nuovo progetto, esegui tutte le migrazioni e metti in .env.local
 * l'URL e le chiavi del NUOVO progetto. Lo script:
 *   1. controlla che il nuovo progetto sia vuoto
 *   2. ricrea gli account con gli stessi id e le stesse email (password provvisorie nuove)
 *   3. scrive ripristino.sql nella cartella del backup, da incollare nell'SQL Editor
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { TABELLE_RIPRISTINO, sqlRipristino, type DatiRipristino } from "../src/lib/dominio/ripristino";

const cartella = process.argv[2];
if (!cartella || !existsSync(join(cartella, "riepilogo.json"))) {
  console.error("\n✗ Indica la cartella del backup, es.: npm run ripristina -- backup/2026-12-04_1930\n");
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const chiave = process.env.SUPABASE_SECRET_KEY;
if (!url || !chiave) {
  console.error("\n✗ Servono NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY (del NUOVO progetto) in .env.local\n");
  process.exit(1);
}
const db = createClient(url, chiave, { auth: { autoRefreshToken: false, persistSession: false } });

const { count, error: erroreConteggio } = await db.from("tessere").select("id", { count: "exact", head: true });
if (erroreConteggio) {
  console.error(`\n✗ Il nuovo progetto non risponde o mancano le migrazioni: ${erroreConteggio.message}\n`);
  process.exit(1);
}
if ((count ?? 0) > 0) {
  console.error("\n✗ Il progetto indicato in .env.local contiene già tessere: il ripristino va fatto su un progetto nuovo.\n");
  process.exit(1);
}

const leggi = (nome: string) => JSON.parse(readFileSync(join(cartella, `${nome}.json`), "utf8"));
// I backup fatti prima della migrazione 0009 non hanno l'archivio delle tessere eliminate.
const leggiTabella = (nome: string) =>
  nome === "tessere_eliminate" && !existsSync(join(cartella, `${nome}.json`)) ? [] : leggi(nome);
const dati = Object.fromEntries(TABELLE_RIPRISTINO.map((t) => [t, leggiTabella(t)])) as DatiRipristino;
const account = leggi("account") as { id: string; email?: string }[];
const nomi = new Map((dati.profili as { id: string; nome: string }[]).map((p) => [p.id, p.nome]));

console.log("\nAccount ricreati (password provvisorie: consegnale di persona)\n");
for (const a of account) {
  if (!a.email) continue;
  const password = randomBytes(12).toString("base64url");
  const { error } = await db.auth.admin.createUser({ id: a.id, email: a.email, password, email_confirm: true });
  if (error && !/already/i.test(error.message)) {
    console.error(`  ✗ ${a.email}: ${error.message}`);
    process.exit(1);
  }
  console.log(`  ${nomi.get(a.id) ?? "?"} · ${a.email} · ${error ? "(esisteva già)" : password}`);
}

const file = join(cartella, "ripristino.sql");
writeFileSync(file, sqlRipristino(dati));
console.log(`
✓ Scritto ${file}
  Aprilo, copia tutto e incollalo nell'SQL Editor del nuovo progetto → Run.
  Poi controlla con: npm run controlla-database
`);
