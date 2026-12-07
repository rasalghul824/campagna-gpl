"use server";

import { redirect } from "next/navigation";
import { PERCORSO_VERIFICA, destinazioneSicura } from "@/lib/instradamento";
import { schemaAccesso } from "@/lib/validazione";
import { creaClientServer } from "@/lib/server/supabase";
import { statoAccesso, utenteCorrente } from "@/lib/server/utente";
import { cancellaAttivita, segnaAttivita } from "@/lib/server/attivita";
import { registraAttivita } from "@/lib/server/registro";

export type StatoAccesso = { errore: string | null };

// Messaggio unico: non rivela se l'email esiste o se è sbagliata la password.
const CREDENZIALI_ERRATE = "Email o password non corrette.";

export async function accedi(_prec: StatoAccesso, form: FormData): Promise<StatoAccesso> {
  const dati = schemaAccesso.safeParse({
    email: form.get("email"),
    password: form.get("password"),
  });
  if (!dati.success) return { errore: CREDENZIALI_ERRATE };

  const supabase = await creaClientServer();
  const { error } = await supabase.auth.signInWithPassword(dati.data);
  if (error) {
    // Supabase limita già i tentativi ripetuti; qui diamo solo il messaggio.
    return { errore: error.status === 429 ? "Troppi tentativi. Riprova tra qualche minuto." : CREDENZIALI_ERRATE };
  }

  // Prima l'attività (sessione appena aperta), poi lo stato che la controlla.
  await segnaAttivita();
  const accesso = await statoAccesso();
  if (accesso.stato !== "ok" && accesso.stato !== "verifica-richiesta") {
    await supabase.auth.signOut();
    return { errore: "Questo account non è abilitato. Rivolgiti al titolare." };
  }

  const destinazione = destinazioneSicura(form.get("da"));
  if (accesso.stato === "verifica-richiesta") {
    // Titolare: la password non basta, serve il codice. L'accesso si
    // registra dopo la verifica (prima il database non gli fa scrivere nulla).
    redirect(destinazione === "/" ? PERCORSO_VERIFICA : `${PERCORSO_VERIFICA}?da=${encodeURIComponent(destinazione)}`);
  }
  await registraAttivita("accesso");
  redirect(destinazione);
}

export async function esci() {
  const supabase = await creaClientServer();
  const utente = await utenteCorrente();
  if (utente) await registraAttivita("uscita");
  await supabase.auth.signOut();
  await cancellaAttivita();
  redirect("/login");
}
