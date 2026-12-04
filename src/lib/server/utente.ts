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

/**
 * Chi è l'utente collegato. Restituisce null se non ha fatto l'accesso,
 * se non ha un profilo o se il profilo è stato disattivato dal titolare.
 * Il profilo si legge con la sessione dell'utente, quindi passa per le
 * regole del database: nessuno può leggere il profilo di un altro.
 */
export const utenteCorrente = cache(async function utenteCorrente(): Promise<Utente | null> {
  const supabase = await creaClientServer();
  const { data: auth } = await supabase.auth.getClaims();
  const id = auth?.claims?.sub;
  if (!id) return null;

  const { data: profilo, error } = await supabase
    .from("profili")
    .select("id, nome, ruolo, attivo")
    .eq("id", id)
    .maybeSingle();

  if (error || !profilo || !profilo.attivo) return null;
  return { id: profilo.id, nome: profilo.nome, ruolo: profilo.ruolo as Ruolo };
});

/**
 * Per le pagine riservate. Senza utente valido si esce: se la sessione c'è
 * ma l'account è stato disattivato, /esci la chiude e porta al login.
 */
export async function richiediUtente(): Promise<Utente> {
  const utente = await utenteCorrente();
  if (!utente) redirect(PERCORSO_USCITA);
  return utente;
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
