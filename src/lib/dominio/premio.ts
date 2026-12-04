import { BONUS_EURO, SOGLIA_LITRI } from "./regole";

export type ValutazionePremio =
  | { stato: "nessun-litro"; messaggio: string }
  | { stato: "pronto"; messaggio: string }
  | { stato: "sotto-soglia"; messaggio: string; conferma: string };

const litri = (n: number) => n.toLocaleString("it-IT", { maximumFractionDigits: 2 });

/**
 * Cosa mostrare accanto al pulsante "Premio dato".
 * Il dipendente può sempre decidere di dare il premio, ma sotto i 500 litri
 * deve confermarlo esplicitamente; con 0 litri il premio non ha senso
 * (lo rifiuta anche il database).
 */
export function valutaPremio(litriDisponibili: number): ValutazionePremio {
  if (litriDisponibili <= 0) {
    return { stato: "nessun-litro", messaggio: "Nessun litro raccolto dall'ultimo premio." };
  }
  if (litriDisponibili >= SOGLIA_LITRI) {
    return {
      stato: "pronto",
      messaggio: `${litri(litriDisponibili)} L raccolti: dai ${BONUS_EURO} € e registra il premio. Il conteggio riparte da 0.`,
    };
  }
  return {
    stato: "sotto-soglia",
    messaggio: `Il cliente ha ${litri(litriDisponibili)} L: ne mancano ${litri(SOGLIA_LITRI - litriDisponibili)} ai ${SOGLIA_LITRI}.`,
    conferma: `Do comunque il premio con ${litri(litriDisponibili)} L (resterà segnalato al titolare)`,
  };
}

export const MOTIVO_MIN = 3;
export const MOTIVO_MAX = 200;

/** Motivo dell'annullamento: obbligatorio, 3–200 caratteri. */
export function motivoValido(motivo: unknown): string | null {
  if (typeof motivo !== "string") return null;
  const t = motivo.trim().replace(/\s+/g, " ");
  return t.length >= MOTIVO_MIN && t.length <= MOTIVO_MAX ? t : null;
}
