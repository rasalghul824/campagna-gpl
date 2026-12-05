/**
 * Emergenza: il titolare ha perso il telefono con l'app di autenticazione.
 * Toglie la verifica in due passaggi dal suo account; al prossimo accesso
 * l'app gli chiederà di configurarla di nuovo (nuovo QR).
 *
 *   npm run azzera-verifica -- --email titolare@esempio.it
 *
 * Usa la chiave SEGRETA (SUPABASE_SECRET_KEY in .env.local): solo dal
 * computer del titolare. Dopo, cambia anche la password se il telefono
 * potrebbe essere in mani altrui.
 */
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";

function esci(messaggio: string): never {
  console.error(`\n✗ ${messaggio}\n`);
  process.exit(1);
}

const { values } = parseArgs({ options: { email: { type: "string" } } });
const email = values.email?.trim().toLowerCase();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) esci("Indica l'email: --email titolare@esempio.it");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const chiaveSegreta = process.env.SUPABASE_SECRET_KEY;
if (!url || !chiaveSegreta) esci("Mancano NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY in .env.local");

const supabase = createClient(url, chiaveSegreta, { auth: { autoRefreshToken: false, persistSession: false } });

let utente: { id: string; email?: string } | undefined;
for (let pagina = 1; !utente; pagina++) {
  const { data, error } = await supabase.auth.admin.listUsers({ page: pagina, perPage: 200 });
  if (error) esci(`Lettura utenti non riuscita: ${error.message}`);
  utente = data.users.find((u) => u.email?.toLowerCase() === email);
  if (data.users.length < 200) break;
}
if (!utente) esci(`Nessun account con email ${email}`);

const { data: fattori, error } = await supabase.auth.admin.mfa.listFactors({ userId: utente.id });
if (error) esci(`Lettura verifica non riuscita: ${error.message}`);
if (fattori.factors.length === 0) {
  console.log(`\nL'account ${email} non ha la verifica in due passaggi configurata: nulla da fare.\n`);
  process.exit(0);
}
for (const f of fattori.factors) {
  const { error: e } = await supabase.auth.admin.mfa.deleteFactor({ id: f.id, userId: utente.id });
  if (e) esci(`Rimozione non riuscita: ${e.message}`);
}
console.log(`\n✓ Verifica in due passaggi tolta da ${email}. Al prossimo accesso si configura di nuovo.\n`);
