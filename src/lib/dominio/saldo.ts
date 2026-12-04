import { SOGLIA_LITRI } from "./regole";

/**
 * Calcolo del saldo di una tessera. Stessa logica della funzione SQL
 * public.calcola_riepilogo (un test verifica che diano lo stesso risultato).
 *
 * Regola della campagna: a 500 litri il cliente riceve 5 € e il conteggio
 * riparte da zero. I litri oltre i 500 non passano al giro successivo.
 *
 * Ogni bonus registra i litri che "consuma" (litriAlMomento: quelli disponibili
 * quando è stato dato, calcolati dal database). Quindi:
 *   litri disponibili = litri delle righe valide − litri consumati dai bonus validi
 * Annullare un bonus restituisce i suoi litri; annullare una riga toglie i suoi.
 */

export type RigaPerSaldo = { litri: number; annullato: boolean };
export type BonusPerSaldo = { litriAlMomento: number; annullato: boolean };

export type Saldo = {
  litriTotali: number;
  bonusDati: number;
  /** Litri raccolti dall'ultimo bonus (dall'inizio, se non ne ha mai ricevuti). */
  litriDisponibili: number;
  /** Quanto manca ai 500 litri (0 se il cliente ha già diritto al premio). */
  litriMancanti: number;
  dirittoBonus: boolean;
  /** Bonus dati con meno di 500 litri raccolti. */
  bonusSottoSoglia: number;
  anomalia: string | null;
};

/** Somme in centesimi di litro per evitare gli errori dei decimali (0,1 + 0,2 ≠ 0,3). */
const cent = (litri: number) => Math.round(litri * 100);

export function calcolaSaldo(righe: readonly RigaPerSaldo[], bonus: readonly BonusPerSaldo[]): Saldo {
  const sogliaCent = SOGLIA_LITRI * 100;
  const totaleCent = righe.filter((r) => !r.annullato).reduce((s, r) => s + cent(r.litri), 0);
  const validi = bonus.filter((b) => !b.annullato);
  const consumatiCent = validi.reduce((s, b) => s + cent(b.litriAlMomento), 0);
  const disponibiliCent = Math.max(0, totaleCent - consumatiCent);
  const bonusSottoSoglia = validi.filter((b) => cent(b.litriAlMomento) < sogliaCent).length;

  return {
    litriTotali: totaleCent / 100,
    bonusDati: validi.length,
    litriDisponibili: disponibiliCent / 100,
    litriMancanti: Math.max(0, sogliaCent - disponibiliCent) / 100,
    dirittoBonus: disponibiliCent >= sogliaCent,
    bonusSottoSoglia,
    anomalia:
      bonusSottoSoglia > 0
        ? `${bonusSottoSoglia === 1 ? "Un bonus è stato dato" : `${bonusSottoSoglia} bonus sono stati dati`} prima dei ${SOGLIA_LITRI} litri`
        : null,
  };
}
