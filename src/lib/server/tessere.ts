import "server-only";
import { creaClientServer } from "@/lib/server/supabase";

export type Riepilogo = {
  id: number;
  targa: string;
  numero: number | null;
  attiva: boolean;
  litriTotali: number;
  bonusMaturati: number;
  bonusDati: number;
  litriDisponibili: number;
  litriMancanti: number;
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
  bonus_maturati: number;
  bonus_dati: number;
  litri_disponibili: string | number;
  litri_mancanti: string | number;
};

function versoRiepilogo(r: RigaRiepilogo): Riepilogo {
  return {
    id: Number(r.id),
    targa: r.targa,
    numero: r.numero,
    attiva: r.attiva,
    litriTotali: Number(r.litri_totali),
    bonusMaturati: r.bonus_maturati,
    bonusDati: r.bonus_dati,
    litriDisponibili: Number(r.litri_disponibili),
    litriMancanti: Number(r.litri_mancanti),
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
