import "server-only";
import { creaClientServer } from "@/lib/server/supabase";

/**
 * Scrive un evento nel registro attività (chi, quando, cosa).
 * Il registro non si può modificare né cancellare: lo impedisce il database.
 * Un errore di scrittura non blocca l'utente ma viene segnalato nei log.
 */
export async function registraAttivita(azione: string, dettagli: Record<string, unknown> = {}) {
  const supabase = await creaClientServer();
  const { error } = await supabase.from("registro_attivita").insert({ azione, dettagli });
  if (error) console.error(`[registro] impossibile registrare "${azione}": ${error.message}`);
}
