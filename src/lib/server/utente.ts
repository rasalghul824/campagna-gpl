import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { creaClientServer, rinnovoNecessario } from "@/lib/server/supabase";
import {
  COOKIE_ATTIVITA,
  MINUTI_INATTIVITA_SERVER,
  PERCORSO_SESSIONE,
  PERCORSO_USCITA,
  PERCORSO_VERIFICA,
  inattivitaScaduta,
  type Ruolo,
} from "@/lib/instradamento";

export type Utente = {
  id: string;
  nome: string;
  ruolo: Ruolo;
};

export type StatoAccesso =
  | { stato: "anonimo" }
  | { stato: "inattivo" }
  | { stato: "da-rinnovare" }
  | { stato: "non-abilitato" }
  | { stato: "verifica-richiesta"; utente: Utente }
  | { stato: "ok"; utente: Utente };

/**
 * Stato dell'accesso, letto una volta per richiesta.
 * "anonimo": nessuna sessione valida. "non-abilitato": sessione valida ma
 * profilo assente o disattivato dal titolare. "verifica-richiesta": è il
 * titolare, ma ha inserito solo la password: deve ancora dare il codice
 * dell'app di autenticazione (il database, fino ad allora, non gli dà
 * alcun potere: vedi migrazione 0008).
 * Il profilo si legge con la sessione dell'utente, quindi passa per le
 * regole del database: nessuno può leggere il profilo di un altro.
 */
export const statoAccesso = cache(async function statoAccesso(): Promise<StatoAccesso> {
  const supabase = await creaClientServer();
  const { data: auth } = await supabase.auth.getClaims();
  const id = auth?.claims?.sub;
  if (!id) return rinnovoNecessario(supabase) ? { stato: "da-rinnovare" } : { stato: "anonimo" };

  // Uscita per inattività: l'ora dell'ultima attività la scrive /sessione
  // (segnale del browser), il login e la verifica; cookie httpOnly.
  const attivita = (await cookies()).get(COOKIE_ATTIVITA)?.value;
  if (inattivitaScaduta(attivita, Date.now(), MINUTI_INATTIVITA_SERVER)) return { stato: "inattivo" };

  const { data: profilo, error } = await supabase
    .from("profili")
    .select("id, nome, ruolo, attivo")
    .eq("id", id)
    .maybeSingle();

  if (error || !profilo || !profilo.attivo) return { stato: "non-abilitato" };
  const utente: Utente = { id: profilo.id, nome: profilo.nome, ruolo: profilo.ruolo as Ruolo };
  if (utente.ruolo === "titolare" && auth?.claims?.aal !== "aal2") return { stato: "verifica-richiesta", utente };
  return { stato: "ok", utente };
});

/** Chi è l'utente collegato; null se non ha fatto l'accesso o non è abilitato. */
export async function utenteCorrente(): Promise<Utente | null> {
  const s = await statoAccesso();
  return s.stato === "ok" ? s.utente : null;
}

/**
 * Per le pagine e le azioni riservate: è il controllo d'accesso dell'app
 * (non c'è un proxy davanti alle pagine), e il database ricontrolla con le
 * sue regole. Senza accesso si torna al login; sessione ferma da troppo o
 * account disattivato: /esci la chiude e porta al login con un messaggio;
 * token scaduto: /sessione lo rinnova; titolare senza codice: /verifica.
 */
export async function richiediUtente(): Promise<Utente> {
  const s = await statoAccesso();
  if (s.stato === "anonimo") redirect("/login");
  if (s.stato === "inattivo") redirect(`${PERCORSO_USCITA}?motivo=inattivita`);
  if (s.stato === "da-rinnovare") redirect(PERCORSO_SESSIONE);
  if (s.stato === "non-abilitato") redirect(PERCORSO_USCITA);
  if (s.stato === "verifica-richiesta") redirect(PERCORSO_VERIFICA);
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
