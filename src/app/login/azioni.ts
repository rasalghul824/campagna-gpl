"use server";

import { redirect } from "next/navigation";
import { destinazioneSicura } from "@/lib/instradamento";
import { schemaAccesso } from "@/lib/validazione";
import { creaClientServer } from "@/lib/server/supabase";
import { utenteCorrente } from "@/lib/server/utente";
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

  const utente = await utenteCorrente();
  if (!utente) {
    await supabase.auth.signOut();
    return { errore: "Questo account non è abilitato. Rivolgiti al titolare." };
  }

  await registraAttivita("accesso");
  redirect(destinazioneSicura(form.get("da")));
}

export async function esci() {
  const supabase = await creaClientServer();
  const utente = await utenteCorrente();
  if (utente) await registraAttivita("uscita");
  await supabase.auth.signOut();
  redirect("/login");
}
