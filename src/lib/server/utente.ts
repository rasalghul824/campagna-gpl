import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { creaClientServer } from "@/lib/server/supabase";
import { PERCORSO_USCITA, type Ruolo } from "@/lib/instradamento";

export type Utente = {
  id: string;
  nome: string;
  ruolo: Ruolo;
};

type StatoAccesso =
  | { stato: "anonimo" }
  | { stato: "non-abilitato" }
  | { stato: "ok"; utente: Utente };

/**
 * Stato dell'accesso, letto una volta per richiesta.
 * "anonimo": nessuna sessione valida. "non-abilitato": sessione valida ma
 * profilo assente o disattivato dal titolare.
 * Il profilo si legge con la sessione dell'utente, quindi passa per le
 * regole del database: nessuno può leggere il profilo di un altro.
 */
const statoAccesso = cache(async function statoAccesso(): Promise<StatoAccesso> {
  const supabase = await creaClientServer();
  const { data: auth } = await supabase.auth.getClaims();
  const id = auth?.claims?.sub;
  if (!id) return { stato: "anonimo" };

  const { data: profilo, error } = await supabase
    .from("profili")
    .select("id, nome, ruolo, attivo")
    .eq("id", id)
    .maybeSingle();

  if (error || !profilo || !profilo.attivo) return { stato: "non-abilitato" };
  return { stato: "ok", utente: { id: profilo.id, nome: profilo.nome, ruolo: profilo.ruolo as Ruolo } };
});

/** Chi è l'utente collegato; null se non ha fatto l'accesso o non è abilitato. */
export async function utenteCorrente(): Promise<Utente | null> {
  const s = await statoAccesso();
  return s.stato === "ok" ? s.utente : null;
}

/**
 * Per le pagine e le azioni riservate. Senza accesso si torna al login;
 * se la sessione c'è ma l'account è stato disattivato, /esci la chiude
 * e porta al login con un messaggio.
 * Il redirect qui (e non solo nel proxy) è quello che il navigatore di
 * Next.js gestisce bene anche durante navigazioni interne e azioni.
 */
export async function richiediUtente(): Promise<Utente> {
  const s = await statoAccesso();
  if (s.stato === "anonimo") redirect("/login");
  if (s.stato === "non-abilitato") redirect(PERCORSO_USCITA);
  return s.utente;
}

/**
 * Per le pagine del titolare: a un dipendente la pagina risulta inesistente
 * (non gli si rivela nemmeno che esiste).
 */
export async function richiediTitolare(): Promise<Utente> {
  const utente = await richiediUtente();
  if (utente.ruolo !== "titolare") notFound();
  return utente;
}
