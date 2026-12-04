import { SOGLIA_LITRI } from "./regole";

/**
 * Calcolo del saldo di una tessera. Stessa logica della funzione SQL
 * public.calcola_riepilogo (un test verifica che diano lo stesso risultato).
 *
 * Il saldo non dipende dall'ordine delle righe né da quando sono state
 * inserite: si somma tutto ciò che è valido e si tolgono 500 litri per
 * ogni bonus già dato. Così una riga inserita in ritardo conta comunque,
 * e i litri oltre i 500 restano al cliente per il bonus successivo.
 */

export type RigaPerSaldo = { litri: number; annullato: boolean };
export type BonusPerSaldo = { annullato: boolean };

export type Saldo = {
  litriTotali: number;
  bonusMaturati: number;
  bonusDati: number;
  /** Litri utili per il prossimo bonus. Negativo = sono stati dati più bonus del dovuto. */
  litriDisponibili: number;
  /** Quanto manca al prossimo bonus (0 se il cliente ne ha già diritto). */
  litriMancanti: number;
  /** Bonus a cui il cliente ha diritto e che non ha ancora ricevuto. */
  bonusSpettanti: number;
  anomalia: string | null;
};

/** Somma in centesimi di litro per evitare gli errori dei numeri decimali (0,1 + 0,2 ≠ 0,3). */
function inCentesimi(litri: number): number {
  return Math.round(litri * 100);
}

export function calcolaSaldo(righe: readonly RigaPerSaldo[], bonus: readonly BonusPerSaldo[]): Saldo {
  const totaleCent = righe.filter((r) => !r.annullato).reduce((s, r) => s + inCentesimi(r.litri), 0);
  const sogliaCent = SOGLIA_LITRI * 100;
  const bonusDati = bonus.filter((b) => !b.annullato).length;
  const bonusMaturati = Math.floor(totaleCent / sogliaCent);
  const disponibiliCent = totaleCent - sogliaCent * bonusDati;

  let mancantiCent: number;
  if (disponibiliCent >= sogliaCent) mancantiCent = 0;
  else if (disponibiliCent < 0) mancantiCent = sogliaCent;
  else mancantiCent = sogliaCent - disponibiliCent;

  return {
    litriTotali: totaleCent / 100,
    bonusMaturati,
    bonusDati,
    litriDisponibili: disponibiliCent / 100,
    litriMancanti: mancantiCent / 100,
    bonusSpettanti: Math.max(0, bonusMaturati - bonusDati),
    anomalia:
      bonusDati > bonusMaturati
        ? `Dati ${bonusDati} bonus ma i litri ne giustificano ${bonusMaturati}`
        : null,
  };
}
