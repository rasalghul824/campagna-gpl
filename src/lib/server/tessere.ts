import "server-only";
import { creaClientServer } from "@/lib/server/supabase";
import { contaRifornimenti } from "@/lib/dominio/ricerca";

export type Riepilogo = {
  id: number;
  targa: string;
  numero: number | null;
  attiva: boolean;
  litriTotali: number;
  bonusDati: number;
  litriDisponibili: number;
  litriMancanti: number;
  dirittoBonus: boolean;
  ultimoRifornimento: string | null;
  ultimoPremio: string | null;
  nota: string | null;
};

export type Rifornimento = {
  id: number;
  foglio: number;
  riga: number;
  data: string;
  litri: number;
  origine: "manuale" | "foto";
  inseritoDa: string;
  inseritoIl: string;
  annullato: boolean;
  motivoAnnullamento: string | null;
};

export type Bonus = { id: number; datoIl: string; datoDa: string; litriAlMomento: number; annullato: boolean };

type RigaRiepilogo = {
  id: number;
  targa: string;
  numero: number | null;
  attiva: boolean;
  litri_totali: string | number;
  bonus_dati: number;
  litri_disponibili: string | number;
  litri_mancanti: string | number;
  diritto_bonus: boolean;
  ultimo_rifornimento?: string | null;
  ultimo_premio?: string | null;
  nota?: string | null; // dalla migrazione 0009
};

function versoRiepilogo(r: RigaRiepilogo): Riepilogo {
  return {
    id: Number(r.id),
    targa: r.targa,
    numero: r.numero,
    attiva: r.attiva,
    litriTotali: Number(r.litri_totali),
    bonusDati: r.bonus_dati,
    litriDisponibili: Number(r.litri_disponibili),
    litriMancanti: Number(r.litri_mancanti),
    dirittoBonus: r.diritto_bonus,
    ultimoRifornimento: r.ultimo_rifornimento ?? null,
    ultimoPremio: r.ultimo_premio ?? null,
    nota: r.nota ?? null,
  };
}

/** Tessera e riepilogo per targa (già normalizzata). null se non esiste. */
export async function riepilogoPerTarga(targa: string): Promise<Riepilogo | null> {
  const supabase = await creaClientServer();
  const { data, error } = await supabase.from("riepilogo_tessere").select("*").eq("targa", targa).maybeSingle();
  if (error) throw new Error(`Lettura tessera non riuscita: ${error.message}`);
  return data ? versoRiepilogo(data as RigaRiepilogo) : null;
}

export async function righeTessera(tesseraId: number): Promise<Rifornimento[]> {
  const supabase = await creaClientServer();
  const { data, error } = await supabase
    .from("rifornimenti")
    .select("id, foglio, riga, data, litri, origine, inserito_da, inserito_il, annullato_il, motivo_annullamento")
    .eq("tessera_id", tesseraId)
    .order("foglio", { ascending: false })
    .order("riga", { ascending: false });
  if (error) throw new Error(`Lettura righe non riuscita: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: Number(r.id),
    foglio: r.foglio,
    riga: r.riga,
    data: r.data,
    litri: Number(r.litri),
    origine: r.origine,
    inseritoDa: r.inserito_da,
    inseritoIl: r.inserito_il,
    annullato: r.annullato_il !== null,
    motivoAnnullamento: r.motivo_annullamento,
  }));
}

export async function bonusTessera(tesseraId: number): Promise<Bonus[]> {
  const supabase = await creaClientServer();
  const { data, error } = await supabase
    .from("bonus")
    .select("id, dato_il, dato_da, litri_al_momento, annullato_il")
    .eq("tessera_id", tesseraId)
    .order("dato_il", { ascending: false });
  if (error) throw new Error(`Lettura bonus non riuscita: ${error.message}`);
  return (data ?? []).map((b) => ({
    id: Number(b.id),
    datoIl: b.dato_il,
    datoDa: b.dato_da,
    litriAlMomento: Number(b.litri_al_momento),
    annullato: b.annullato_il !== null,
  }));
}

/** Supabase restituisce al massimo 1000 righe per volta: qui si leggono tutte, a blocchi. */
async function tutte<T>(leggi: (da: number, a: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const BLOCCO = 1000;
  const risultato: T[] = [];
  for (let da = 0; ; da += BLOCCO) {
    const { data, error } = await leggi(da, da + BLOCCO - 1);
    if (error) throw new Error(error.message);
    risultato.push(...(data ?? []));
    if (!data || data.length < BLOCCO) return risultato;
    if (da > 200_000) throw new Error("Troppi dati da leggere");
  }
}

/** Ricerca "contiene" sulla targa. `testo` deve essere già normalizzato (solo A-Z e 0-9). */
export async function cercaTessere(testo: string, limite = 20): Promise<Riepilogo[]> {
  if (!/^[A-Z0-9]+$/.test(testo)) return [];
  const supabase = await creaClientServer();
  const { data, error } = await supabase
    .from("riepilogo_tessere")
    .select("*")
    .ilike("targa", `%${testo}%`)
    .order("targa")
    .limit(limite);
  if (error) throw new Error(`Ricerca non riuscita: ${error.message}`);
  return (data ?? []).map((r) => versoRiepilogo(r as RigaRiepilogo));
}

export async function elencoClienti(): Promise<Riepilogo[]> {
  const supabase = await creaClientServer();
  const righe = await tutte<RigaRiepilogo>((da, a) =>
    supabase.from("riepilogo_tessere").select("*").order("id").range(da, a),
  );
  return righe.map(versoRiepilogo);
}

export type PremioElenco = { tesseraId: number; datoIl: string; datoDa: string; litriAlMomento: number; annullato: boolean; motivo: string | null };

export async function elencoPremi(): Promise<PremioElenco[]> {
  const supabase = await creaClientServer();
  const righe = await tutte<{
    tessera_id: number;
    dato_il: string;
    dato_da: string;
    litri_al_momento: string | number;
    annullato_il: string | null;
    motivo_annullamento: string | null;
  }>((da, a) =>
    supabase
      .from("bonus")
      .select("tessera_id, dato_il, dato_da, litri_al_momento, annullato_il, motivo_annullamento")
      .order("id")
      .range(da, a),
  );
  return righe.map((b) => ({
    tesseraId: Number(b.tessera_id),
    datoIl: b.dato_il,
    datoDa: b.dato_da,
    litriAlMomento: Number(b.litri_al_momento),
    annullato: b.annullato_il !== null,
    motivo: b.motivo_annullamento,
  }));
}

/**
 * Numero di rifornimenti validi (righe non annullate) per tessera, per la
 * classifica dei clienti più fedeli. Si usa solo nelle pagine del titolare,
 * che prima chiamano richiediTitolare(). Legge solo l'id della tessera di
 * ogni riga, quindi resta leggera anche con molte righe.
 */
export async function conteggioRifornimenti(): Promise<Map<number, number>> {
  const supabase = await creaClientServer();
  const righe = await tutte<{ tessera_id: number }>((da, a) =>
    supabase.from("rifornimenti").select("tessera_id").is("annullato_il", null).order("id").range(da, a),
  );
  return contaRifornimenti(righe.map((r) => Number(r.tessera_id)));
}

export type RifornimentoElenco = Rifornimento & { tesseraId: number };

export async function elencoRifornimenti(): Promise<RifornimentoElenco[]> {
  const supabase = await creaClientServer();
  const righe = await tutte<{
    id: number;
    tessera_id: number;
    foglio: number;
    riga: number;
    data: string;
    litri: string | number;
    origine: "manuale" | "foto";
    inserito_da: string;
    inserito_il: string;
    annullato_il: string | null;
    motivo_annullamento: string | null;
  }>((da, a) =>
    supabase
      .from("rifornimenti")
      .select("id, tessera_id, foglio, riga, data, litri, origine, inserito_da, inserito_il, annullato_il, motivo_annullamento")
      .order("id")
      .range(da, a),
  );
  return righe.map((r) => ({
    id: Number(r.id),
    tesseraId: Number(r.tessera_id),
    foglio: r.foglio,
    riga: r.riga,
    data: r.data,
    litri: Number(r.litri),
    origine: r.origine,
    inseritoDa: r.inserito_da,
    inseritoIl: r.inserito_il,
    annullato: r.annullato_il !== null,
    motivoAnnullamento: r.motivo_annullamento,
  }));
}

/** Nomi del personale (solo il titolare li vede tutti: per gli altri resta il proprio). */
export async function nomiPersonale(): Promise<Map<string, string>> {
  const supabase = await creaClientServer();
  const { data } = await supabase.from("profili").select("id, nome");
  return new Map((data ?? []).map((p) => [p.id, p.nome]));
}

