import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";

const RADICE = join(__dirname, "..", "..");

/**
 * Crea un database nuovo e vuoto, applica lo "shim" di Supabase e tutte
 * le migrazioni in ordine. Ogni file di test lavora sul suo database.
 */
export async function preparaDatabase(nome: string) {
  const base = process.env.DATABASE_URL ?? "postgres://postgres@localhost:5432/postgres";
  const admin = new Client({ connectionString: base });
  await admin.connect();
  await admin.query(`drop database if exists ${nome} with (force)`);
  await admin.query(`create database ${nome}`);
  await admin.end();

  const db = new Client({ connectionString: urlDatabase(nome) });
  await db.connect();

  await db.query(readFileSync(join(RADICE, "tests/db/shim-supabase.sql"), "utf8"));
  const cartella = join(RADICE, "supabase/migrations");
  for (const file of readdirSync(cartella).filter((f) => f.endsWith(".sql")).sort()) {
    await db.query(readFileSync(join(cartella, file), "utf8"));
  }
  return db;
}

/** Indirizzo del database di prova (per aprire una seconda connessione nei test di concorrenza). */
export function urlDatabase(nome: string): string {
  const url = new URL(process.env.DATABASE_URL ?? "postgres://postgres@localhost:5432/postgres");
  url.pathname = `/${nome}`;
  return url.toString();
}

export async function creaUtente(
  db: Client,
  dati: { email: string; nome: string; ruolo?: "titolare" | "dipendente"; attivo?: boolean },
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    "insert into auth.users (email) values ($1) returning id",
    [dati.email],
  );
  const id = rows[0].id;
  await db.query("insert into public.profili (id, nome, ruolo, attivo) values ($1, $2, $3, $4)", [
    id,
    dati.nome,
    dati.ruolo ?? "dipendente",
    dati.attivo ?? true,
  ]);
  return id;
}

/**
 * `aal`: livello della sessione. "aal2" = confermata con il codice
 * dell'app di autenticazione (predefinito nei test); "aal1" = solo password.
 */
type Chi = { tipo: "anonimo" } | { tipo: "utente"; id: string; aal?: "aal1" | "aal2" } | { tipo: "servizio" };

/**
 * Esegue `fn` con i permessi di qualcuno, come farebbe Supabase con il suo
 * token. Tutto avviene in una transazione annullata alla fine, così i test
 * non si influenzano tra loro.
 */
export async function come<T>(db: Client, chi: Chi, fn: () => Promise<T>): Promise<T> {
  await db.query("begin");
  try {
    if (chi.tipo === "anonimo") {
      await db.query("set local role anon");
    } else if (chi.tipo === "servizio") {
      await db.query("set local role service_role");
    } else {
      await db.query("set local role authenticated");
      await db.query("select set_config('request.jwt.claim.sub', $1, true)", [chi.id]);
      await db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: chi.id, role: "authenticated", aal: chi.aal ?? "aal2" }),
      ]);
    }
    return await fn();
  } finally {
    await db.query("rollback");
  }
}

/** Esegue una query e restituisce l'errore (o null se è andata a buon fine). */
export async function errore(db: Client, sql: string, valori: unknown[] = []) {
  await db.query("savepoint prova");
  try {
    await db.query(sql, valori);
    await db.query("release savepoint prova");
    return null;
  } catch (e) {
    await db.query("rollback to savepoint prova");
    return e as Error & { code?: string };
  }
}
