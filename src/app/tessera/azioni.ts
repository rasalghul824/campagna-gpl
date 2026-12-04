"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { controllaTarga } from "@/lib/dominio/targa";
import { validaLotto } from "@/lib/dominio/inserimento";
import { creaClientServer } from "@/lib/server/supabase";
import { richiediUtente } from "@/lib/server/utente";
import { registraAttivita } from "@/lib/server/registro";
import { righeTessera } from "@/lib/server/tessere";
import { interpretaLettura, tipoImmagine, type EsitoLettura } from "@/lib/dominio/lettura";
import { prossimaRiga } from "@/lib/dominio/inserimento";
import { oggiItalia } from "@/lib/dominio/rifornimento";
import {
  DIMENSIONE_MASSIMA_FOTO,
  LetturaNonRiuscita,
  MESSAGGI_ERRORE,
  leggiFotoConGemini,
} from "@/lib/server/gemini";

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
    console.error(`[tessere] creazione non riuscita: ${error.code} ${error.message}`);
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
  const origine = form.get("origine") === "foto" ? "foto" : "manuale";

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
    p_origine: origine,
  });

  if (error) {
    console.error(`[righe] salvataggio non riuscito: ${error.code} ${error.message}`);
    if (error.code === "23505") {
      return {
        ...vuoto,
        errore: "Una delle righe risulta già registrata (forse Salva è stato premuto due volte). Nessuna riga salvata: controlla l'elenco.",
      };
    }
    if (error.code === "22023") return { ...vuoto, errore: error.message };
    if (error.code === "PGRST202" || error.code === "42883") {
      return { ...vuoto, errore: "Il database non è aggiornato (manca una migrazione). Avvisa il titolare: npm run controlla-database." };
    }
    if (error.code === "42501") return { ...vuoto, errore: "Operazione non permessa: account o tessera non abilitati." };
    return { ...vuoto, errore: `Salvataggio non riuscito (codice ${error.code ?? "?"}). Nessuna riga salvata: riprova.` };
  }

  refresh();
  return { ...vuoto, salvate: Number(data) };
}

/**
 * Legge la foto della tessera con Gemini e propone le righe nuove.
 * Non salva nulla: le righe vanno nel modulo, il dipendente le controlla e salva.
 * La foto non viene conservata, né qui né su Supabase.
 */
export async function leggiFoto(form: FormData): Promise<EsitoLettura> {
  await richiediUtente();

  const tesseraId = Number(form.get("tesseraId"));
  if (!Number.isInteger(tesseraId) || tesseraId <= 0) return { ok: false, errore: "Tessera non valida" };

  const file = form.get("foto");
  if (!(file instanceof File) || file.size === 0) return { ok: false, errore: "Nessuna foto ricevuta" };
  if (file.size > DIMENSIONE_MASSIMA_FOTO) return { ok: false, errore: "Foto troppo grande. Riprova." };
  const dati = new Uint8Array(await file.arrayBuffer());
  const tipo = tipoImmagine(dati);
  if (!tipo) return { ok: false, errore: "Il file non è una foto valida" };

  const supabase = await creaClientServer();
  const { data: tessera } = await supabase.from("tessere").select("targa").eq("id", tesseraId).maybeSingle();
  if (!tessera) return { ok: false, errore: "Tessera non trovata" };

  const esistenti = await righeTessera(tesseraId);
  const oggi = oggiItalia();

  try {
    const grezza = await leggiFotoConGemini({ dati, tipo }, oggi);
    const esito = interpretaLettura(grezza, {
      targaAttesa: tessera.targa,
      esistenti,
      foglioPredefinito: prossimaRiga(esistenti).foglio,
      oggi,
    });
    await registraAttivita("lettura_foto", {
      tessera_id: tesseraId,
      esito: esito.ok ? "ok" : "non_valida",
      righe_proposte: esito.ok ? esito.righeNuove.length : 0,
      targa_coincide: esito.ok ? esito.targaCoincide : null,
    });
    if (esito.ok && esito.differenze.length > 0) {
      // Possibile modifica a penna di righe già registrate: resta nel registro per il titolare.
      await registraAttivita("riga_diversa_su_foto", {
        tessera_id: tesseraId,
        targa: tessera.targa,
        differenze: esito.differenze.slice(0, 15),
      });
    }
    return esito;
  } catch (e) {
    const tipoErrore = e instanceof LetturaNonRiuscita ? e.tipo : "rete";
    console.error(`[gemini] lettura non riuscita: ${tipoErrore} ${(e as Error).message}`);
    await registraAttivita("lettura_foto", { tessera_id: tesseraId, esito: tipoErrore });
    return { ok: false, errore: MESSAGGI_ERRORE[tipoErrore] };
  }
}
