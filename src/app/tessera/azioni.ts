"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { controllaTarga } from "@/lib/dominio/targa";
import { validaLotto } from "@/lib/dominio/inserimento";
import { creaClientServer } from "@/lib/server/supabase";
import { richiediUtente } from "@/lib/server/utente";
import { registraAttivita } from "@/lib/server/registro";
import { righeTessera } from "@/lib/server/tessere";

export type StatoSemplice = { errore: string | null };

export type StatoRighe = {
  errore: string | null;
  erroriRighe: { indice: number; messaggio: string }[];
  salvate: number;
};

/** Ricerca: normalizza la targa e apre la sua pagina. */
export async function cercaTarga(_prec: StatoSemplice, form: FormData): Promise<StatoSemplice> {
  await richiediUtente();
  const esito = controllaTarga(String(form.get("targa") ?? ""));
  if (!esito.valida) return { errore: esito.errore };
  redirect(`/tessera/${esito.targa}`);
}

export async function creaTessera(_prec: StatoSemplice, form: FormData): Promise<StatoSemplice> {
  await richiediUtente();
  const esito = controllaTarga(String(form.get("targa") ?? ""));
  if (!esito.valida) return { errore: esito.errore };

  const numeroGrezzo = String(form.get("numero") ?? "").trim();
  let numero: number | null = null;
  if (numeroGrezzo) {
    if (!/^\d{1,9}$/.test(numeroGrezzo) || Number(numeroGrezzo) === 0) {
      return { errore: "Numero tessera non valido" };
    }
    numero = Number(numeroGrezzo);
  }

  const supabase = await creaClientServer();
  const { error } = await supabase.from("tessere").insert({ targa: esito.targa, numero });
  if (error) {
    if (error.code === "23505" && error.message.includes("numero")) {
      return { errore: `Il numero tessera ${numero} è già assegnato a un'altra targa` };
    }
    // Targa già presente (es. creata nello stesso momento da un collega): si apre quella.
    if (error.code !== "23505") return { errore: "Tessera non creata. Riprova." };
  } else {
    await registraAttivita("crea_tessera", { targa: esito.targa, numero });
  }
  redirect(`/tessera/${esito.targa}`);
}

export async function aggiungiRighe(_prec: StatoRighe, form: FormData): Promise<StatoRighe> {
  await richiediUtente();
  const vuoto: StatoRighe = { errore: null, erroriRighe: [], salvate: 0 };

  const tesseraId = Number(form.get("tesseraId"));
  if (!Number.isInteger(tesseraId) || tesseraId <= 0) return { ...vuoto, errore: "Tessera non valida" };

  let input: unknown;
  try {
    input = JSON.parse(String(form.get("righe") ?? "[]"));
  } catch {
    return { ...vuoto, errore: "Dati del modulo non leggibili. Ricarica la pagina." };
  }

  const esistenti = await righeTessera(tesseraId);
  const esito = validaLotto(input, esistenti);
  if (!esito.valido) {
    return { ...vuoto, errore: esito.generale ?? "Correggi le righe segnate", erroriRighe: esito.errori };
  }

  const supabase = await creaClientServer();
  const { data, error } = await supabase.rpc("aggiungi_rifornimenti", {
    p_tessera_id: tesseraId,
    p_righe: esito.righe,
    p_origine: "manuale",
  });

  if (error) {
    if (error.code === "23505") {
      return {
        ...vuoto,
        errore: "Una delle righe risulta già registrata (forse Salva è stato premuto due volte). Nessuna riga salvata: controlla l'elenco.",
      };
    }
    if (error.code === "22023") return { ...vuoto, errore: error.message };
    return { ...vuoto, errore: "Salvataggio non riuscito. Nessuna riga salvata: riprova." };
  }

  refresh();
  return { ...vuoto, salvate: Number(data) };
}
