/**
 * Crea un account per il titolare o per un dipendente.
 *
 *   npm run crea-utente -- --email mario@esempio.it --nome "Mario" --ruolo dipendente
 *
 * Usa la chiave SEGRETA di Supabase (SUPABASE_SECRET_KEY in .env.local):
 * va eseguito solo dal computer del titolare, mai dentro l'app.
 * Stampa una password provvisoria da consegnare a voce o di persona.
 */
import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { schemaNuovoUtente } from "../src/lib/validazione";

function esci(messaggio: string): never {
  console.error(`\n✗ ${messaggio}\n`);
  process.exit(1);
}

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    nome: { type: "string" },
    ruolo: { type: "string", default: "dipendente" },
  },
});

const dati = schemaNuovoUtente.safeParse(values);
if (!dati.success) esci(dati.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n  "));

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const chiaveSegreta = process.env.SUPABASE_SECRET_KEY;
if (!url || !chiaveSegreta) esci("Mancano NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY in .env.local");

const supabase = createClient(url, chiaveSegreta, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const password = randomBytes(12).toString("base64url"); // 16 caratteri casuali

const { data: creato, error: erroreAuth } = await supabase.auth.admin.createUser({
  email: dati.data.email,
  password,
  email_confirm: true,
});
if (erroreAuth || !creato.user) esci(`Account non creato: ${erroreAuth?.message ?? "errore sconosciuto"}`);

const { error: erroreProfilo } = await supabase
  .from("profili")
  .insert({ id: creato.user.id, nome: dati.data.nome, ruolo: dati.data.ruolo });

if (erroreProfilo) {
  // Niente account a metà: se il profilo non si crea, si toglie anche l'account.
  await supabase.auth.admin.deleteUser(creato.user.id);
  esci(`Profilo non creato, account annullato: ${erroreProfilo.message}`);
}

console.log(`
✓ Account creato
  Nome:     ${dati.data.nome}
  Email:    ${dati.data.email}
  Ruolo:    ${dati.data.ruolo}
  Password provvisoria: ${password}

Consegnala di persona. Non inviarla per messaggio.
`);
