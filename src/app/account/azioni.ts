"use server";

import { schemaCambioPassword } from "@/lib/validazione";
import { creaClientServer } from "@/lib/server/supabase";
import { richiediUtente } from "@/lib/server/utente";
import { registraAttivita } from "@/lib/server/registro";

export type StatoPassword = { errore: string | null; fatto: boolean };

export async function cambiaPassword(_prec: StatoPassword, form: FormData): Promise<StatoPassword> {
  await richiediUtente();
  const dati = schemaCambioPassword.safeParse({
    attuale: form.get("attuale"),
    nuova: form.get("nuova"),
    ripeti: form.get("ripeti"),
  });
  if (!dati.success) return { errore: dati.error.issues[0]?.message ?? "Dati non validi", fatto: false };

  const supabase = await creaClientServer();
  const { data: auth } = await supabase.auth.getClaims();
  const email = auth?.claims?.email;
  if (typeof email !== "string") return { errore: "Sessione scaduta: rifai l'accesso", fatto: false };

  // Si verifica la password attuale prima di cambiarla: chi trova il telefono sbloccato non può cambiarla.
  const { error: verifica } = await supabase.auth.signInWithPassword({ email, password: dati.data.attuale });
  if (verifica) return { errore: "La password attuale non è corretta", fatto: false };

  const { error } = await supabase.auth.updateUser({ password: dati.data.nuova });
  if (error) {
    console.error(`[password] cambio non riuscito: ${error.code} ${error.message}`);
    return { errore: "Cambio non riuscito. Riprova.", fatto: false };
  }
  await registraAttivita("cambio_password");
  return { errore: null, fatto: true };
}
