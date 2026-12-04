import { calcolaSaldo } from "./saldo";

/**
 * Controllo di un backup: dal solo contenuto del backup si ricalcola il saldo
 * di ogni tessera e lo si confronta con quello del database in quel momento.
 * Se coincidono, il backup contiene tutto ciò che serve a ricostruire i dati.
 */

export type TabelleBackup = {
  tessere: { id: number; targa: string }[];
  rifornimenti: { tessera_id: number; litri: number | string; annullato_il: string | null }[];
  bonus: { tessera_id: number; litri_al_momento: number | string; annullato_il: string | null }[];
};

export type SaldoLive = { id: number; targa: string; litri_totali: number | string; litri_disponibili: number | string; bonus_dati: number };

export type EsitoConfronto = { tessereControllate: number; differenze: string[]; mancanti: string[] };

export function confrontaBackup(backup: TabelleBackup, live: readonly SaldoLive[]): EsitoConfronto {
  const righePer = new Map<number, { litri: number; annullato: boolean }[]>();
  for (const r of backup.rifornimenti) {
    const lista = righePer.get(Number(r.tessera_id)) ?? [];
    lista.push({ litri: Number(r.litri), annullato: r.annullato_il !== null });
    righePer.set(Number(r.tessera_id), lista);
  }
  const premiPer = new Map<number, { litriAlMomento: number; annullato: boolean }[]>();
  for (const b of backup.bonus) {
    const lista = premiPer.get(Number(b.tessera_id)) ?? [];
    lista.push({ litriAlMomento: Number(b.litri_al_momento), annullato: b.annullato_il !== null });
    premiPer.set(Number(b.tessera_id), lista);
  }

  const nelBackup = new Set(backup.tessere.map((t) => Number(t.id)));
  const differenze: string[] = [];
  const mancanti: string[] = [];
  let tessereControllate = 0;

  for (const t of live) {
    const id = Number(t.id);
    if (!nelBackup.has(id)) {
      mancanti.push(t.targa);
      continue;
    }
    tessereControllate++;
    const s = calcolaSaldo(righePer.get(id) ?? [], premiPer.get(id) ?? []);
    const attesi = { totali: Number(t.litri_totali), disponibili: Number(t.litri_disponibili), premi: t.bonus_dati };
    if (s.litriTotali !== attesi.totali || s.litriDisponibili !== attesi.disponibili || s.bonusDati !== attesi.premi) {
      differenze.push(
        `${t.targa}: backup ${s.litriTotali} L / ${s.litriDisponibili} L / ${s.bonusDati} premi, database ${attesi.totali} L / ${attesi.disponibili} L / ${attesi.premi} premi`,
      );
    }
  }
  return { tessereControllate, differenze, mancanti };
}
