"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { controllaTarga } from "@/lib/dominio/targa";
import { validaLotto } from "@/lib/dominio/inserimento";
import { creaClientServer } from "@/lib/server/supabase";
import { richiediUtente } from "@/lib/server/utente";
import { registraAttivita } from "@/lib/server/registro";
import { cercaTessere, righeTessera } from "@/lib/server/tessere";
import { preparaRicerca } from "@/lib/dominio/ricerca";
import { interpretaLettura, tipoImmagine, type EsitoLettura } from "@/lib/dominio/lettura";
import { prossimaRiga } from "@/lib/dominio/inserimento";
import { motivoValido } from "@/lib/dominio/premio";
import { oggiItalia } from "@/lib/dominio/rifornimento";
import { confermaEliminazione, leggiNumeroTessera, validaCorrezione } from "@/lib/dominio/correzione";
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

export type StatoRicerca = {
  errore: string | null;
  testo: string;
  risultati: { targa: string; litriDisponibili: number; dirittoBonus: boolean; attiva: boolean }[];
};

/**
 * Ricerca per targa, anche parziale. Se la targa esiste esatta si apre subito;
 * se non c'è nessuna tessera e il testo è una targa valida, si apre la pagina
 * per crearla; altrimenti si mostrano le tessere che contengono il testo.
 */
export async function cercaTarga(_prec: StatoRicerca, form: FormData): Promise<StatoRicerca> {
  await richiediUtente();
  const ricerca = preparaRicerca(String(form.get("targa") ?? ""));
  const vuoto = { testo: "", risultati: [] };
  if (ricerca.tipo === "vuota") return { ...vuoto, errore: "Scrivi la targa (o una parte)" };
  if (ricerca.tipo === "troppo-corta") return { ...vuoto, errore: "Scrivi almeno 2 caratteri" };

  const trovate = await cercaTessere(ricerca.testo);
  if (trovate.some((t) => t.targa === ricerca.testo)) redirect(`/tessera/${ricerca.testo}`);
  if (trovate.length === 0) {
    if (ricerca.potrebbeEssereTarga) redirect(`/tessera/${ricerca.testo}`);
    return { ...vuoto, testo: ricerca.testo, errore: `Nessuna tessera contiene «${ricerca.testo}»` };
  }
  return {
    errore: null,
    testo: ricerca.testo,
    risultati: trovate.map((t) => ({
      targa: t.targa,
      litriDisponibili: t.litriDisponibili,
      dirittoBonus: t.dirittoBonus,
      attiva: t.attiva,
    })),
  };
}

export async function creaTessera(_prec: StatoSemplice, form: FormData): Promise<StatoSemplice> {
  await richiediUtente();
  const esito = controllaTarga(String(form.get("targa") ?? ""));
  if (!esito.valida) return { errore: esito.errore };

  const letto = leggiNumeroTessera(form.get("numero"));
  if (!letto.ok) return { errore: "Numero tessera non valido" };
  const numero = letto.numero;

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

export type StatoPremio = { errore: string | null; registrato: number | null };

/** Il dipendente ha dato i 5 €: registra il premio e azzera il conteggio. */
export async function registraPremio(_prec: StatoPremio, form: FormData): Promise<StatoPremio> {
  await richiediUtente();
  const tesseraId = Number(form.get("tesseraId"));
  if (!Number.isInteger(tesseraId) || tesseraId <= 0) return { errore: "Tessera non valida", registrato: null };

  const supabase = await creaClientServer();
  // Sotto soglia serve la conferma esplicita: la ricontrolliamo qui, non ci si fida del pulsante.
  const { data: riepilogo } = await supabase
    .from("riepilogo_tessere")
    .select("litri_disponibili, diritto_bonus")
    .eq("id", tesseraId)
    .maybeSingle();
  if (!riepilogo) return { errore: "Tessera non trovata", registrato: null };
  if (!riepilogo.diritto_bonus && form.get("conferma") !== "si") {
    return { errore: "Il cliente non ha ancora 500 litri: spunta la conferma per dare comunque il premio.", registrato: null };
  }

  const { data, error } = await supabase.rpc("registra_premio", { p_tessera_id: tesseraId });
  if (error) {
    console.error(`[premio] non registrato: ${error.code} ${error.message}`);
    if (error.code === "22023") return { errore: error.message, registrato: null };
    if (error.code === "PGRST202") {
      return { errore: "Il database non è aggiornato (manca una migrazione): npm run controlla-database.", registrato: null };
    }
    return { errore: `Premio non registrato (codice ${error.code ?? "?"}). Riprova.`, registrato: null };
  }
  refresh();
  return { errore: null, registrato: Number(data) };
}

/** Solo il titolare: annulla una riga o un premio, con motivo. */
export async function annullaVoce(_prec: StatoSemplice, form: FormData): Promise<StatoSemplice> {
  const utente = await richiediUtente();
  if (utente.ruolo !== "titolare") return { errore: "Solo il titolare può annullare" };

  const tipo = form.get("tipo");
  const id = Number(form.get("id"));
  const motivo = motivoValido(form.get("motivo"));
  if (tipo !== "riga" && tipo !== "premio") return { errore: "Richiesta non valida" };
  if (!Number.isInteger(id) || id <= 0) return { errore: "Richiesta non valida" };
  if (!motivo) return { errore: "Scrivi il motivo (almeno 3 caratteri)" };

  const supabase = await creaClientServer();
  const { error } = await supabase.rpc(tipo === "riga" ? "annulla_rifornimento" : "annulla_bonus", {
    p_id: id,
    p_motivo: motivo,
  });
  if (error) {
    console.error(`[annulla] ${tipo} ${id}: ${error.code} ${error.message}`);
    return { errore: error.code === "42501" ? error.message : `Annullamento non riuscito (codice ${error.code ?? "?"})` };
  }
  refresh();
  return { errore: null };
}

/** Errori comuni delle funzioni di correzione ed eliminazione del database. */
function messaggioErroreTessera(error: { code?: string; message: string }, operazione: string): string {
  if (error.code === "22023" || error.code === "23505" || error.code === "42501" || error.code === "P0002") {
    if (error.code === "23505" && /tessere_targa_key/.test(error.message)) return "Questa targa ha già una sua tessera";
    if (error.code === "23505" && /tessere_numero_key/.test(error.message)) return "Questo numero tessera è già assegnato a un'altra targa";
    return error.message;
  }
  if (error.code === "PGRST202" || error.code === "42883") {
    return "Il database non è aggiornato (manca la migrazione 0009). Avvisa il titolare: npm run controlla-database.";
  }
  return `${operazione} non riuscita (codice ${error.code ?? "?"}). Riprova.`;
}

/**
 * Corregge targa, numero e nota di una tessera. Chi può farlo lo decide il
 * database: il titolare sempre, gli altri solo se la tessera è ancora vuota.
 */
export async function correggiTessera(_prec: StatoSemplice, form: FormData): Promise<StatoSemplice> {
  await richiediUtente();
  const tesseraId = Number(form.get("tesseraId"));
  if (!Number.isInteger(tesseraId) || tesseraId <= 0) return { errore: "Tessera non valida" };

  const supabase = await creaClientServer();
  const { data: attuale } = await supabase
    .from("tessere")
    .select("targa, numero, nota")
    .eq("id", tesseraId)
    .maybeSingle();
  if (!attuale) return { errore: "Tessera non trovata (forse è stata eliminata)" };

  const esito = validaCorrezione(attuale, {
    targa: form.get("targa"),
    numero: form.get("numero"),
    nota: form.get("nota"),
    motivo: form.get("motivo"),
  });
  if (!esito.valida) return { errore: esito.errore };

  const { data, error } = await supabase.rpc("correggi_tessera", {
    p_id: tesseraId,
    p_targa: esito.dati.targa,
    p_numero: esito.dati.numero,
    p_nota: esito.dati.nota,
    p_motivo: esito.motivo,
  });
  if (error) {
    console.error(`[tessere] correzione ${tesseraId} non riuscita: ${error.code} ${error.message}`);
    return { errore: messaggioErroreTessera(error, "Correzione") };
  }
  const nuova = String(data);
  if (nuova !== attuale.targa) redirect(`/tessera/${nuova}`);
  refresh();
  return { errore: null };
}

/**
 * Elimina una tessera con le sue righe e i suoi premi. Il database ne tiene
 * una copia nell'archivio (visibile al titolare) e annota tutto nel registro.
 */
export async function eliminaTessera(_prec: StatoSemplice, form: FormData): Promise<StatoSemplice> {
  await richiediUtente();
  const tesseraId = Number(form.get("tesseraId"));
  if (!Number.isInteger(tesseraId) || tesseraId <= 0) return { errore: "Tessera non valida" };
  const motivo = motivoValido(form.get("motivo"));
  if (!motivo) return { errore: "Scrivi il motivo dell'eliminazione (almeno 3 caratteri)" };

  const supabase = await creaClientServer();
  const { data: tessera } = await supabase.from("tessere").select("targa").eq("id", tesseraId).maybeSingle();
  if (!tessera) return { errore: "Tessera non trovata (forse è già stata eliminata)" };
  if (!confermaEliminazione(tessera.targa, form.get("conferma"))) {
    return { errore: `Per confermare riscrivi la targa ${tessera.targa}` };
  }

  const { error } = await supabase.rpc("elimina_tessera", { p_id: tesseraId, p_motivo: motivo });
  if (error) {
    console.error(`[tessere] eliminazione ${tesseraId} non riuscita: ${error.code} ${error.message}`);
    return { errore: messaggioErroreTessera(error, "Eliminazione") };
  }
  redirect(`/?eliminata=${encodeURIComponent(tessera.targa)}`);
}
