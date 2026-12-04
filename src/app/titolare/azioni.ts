"use server";

import { refresh } from "next/cache";
import { creaClientServer } from "@/lib/server/supabase";
import { richiediTitolare } from "@/lib/server/utente";
import { registraAttivita } from "@/lib/server/registro";

export type StatoPersonale = { errore: string | null };

/** Il titolare attiva o disattiva un account (non il proprio: lo impedisce anche il database). */
export async function impostaAttivo(_prec: StatoPersonale, form: FormData): Promise<StatoPersonale> {
  const titolare = await richiediTitolare();
  const id = String(form.get("id") ?? "");
  const attivo = form.get("attivo") === "si";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { errore: "Richiesta non valida" };
  if (id === titolare.id) return { errore: "Non puoi disattivare il tuo account" };

  const supabase = await creaClientServer();
  const { data, error } = await supabase.from("profili").update({ attivo }).eq("id", id).select("nome");
  if (error || !data?.length) {
    console.error(`[personale] modifica non riuscita: ${error?.code} ${error?.message}`);
    return { errore: "Modifica non riuscita" };
  }
  await registraAttivita("modifica_personale", { profilo: id, nome: data[0].nome, attivo });
  refresh();
  return { errore: null };
}
