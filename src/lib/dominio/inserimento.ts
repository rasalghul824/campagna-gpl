import { oggiItalia, schemaRiga, type RigaRifornimento } from "./rifornimento";

export const RIGHE_PER_VOLTA_MAX = 30;

/** Riga già registrata sulla tessera (data e litri servono ai controlli di coerenza). */
export type RigaEsistente = { foglio: number; riga: number; annullato: boolean; data?: string; litri?: number };

export type EsitoLotto =
  | { valido: true; righe: RigaRifornimento[] }
  | { valido: false; errori: { indice: number; messaggio: string }[]; generale?: string };

const chiave = (foglio: number, riga: number) => `${foglio}-${riga}`;

/**
 * Controlla un gruppo di righe prima di salvarle: ogni riga valida, nessuna
 * ripetuta nel gruppo, nessuna già registrata sulla tessera. Gli errori
 * indicano la posizione della riga nel modulo (indice da 0).
 * Il database ricontrolla comunque tutto: questa è la versione "gentile",
 * che spiega al dipendente cosa correggere.
 */
export function validaLotto(
  input: unknown,
  esistenti: readonly RigaEsistente[],
  oggi: string = oggiItalia(),
): EsitoLotto {
  if (!Array.isArray(input) || input.length === 0) {
    return { valido: false, errori: [], generale: "Aggiungi almeno una riga" };
  }
  if (input.length > RIGHE_PER_VOLTA_MAX) {
    return { valido: false, errori: [], generale: `Massimo ${RIGHE_PER_VOLTA_MAX} righe per volta` };
  }

  const schema = schemaRiga(oggi);
  const occupate = new Set(esistenti.filter((e) => !e.annullato).map((e) => chiave(e.foglio, e.riga)));
  const viste = new Map<string, number>();
  const errori: { indice: number; messaggio: string }[] = [];
  const righe: RigaRifornimento[] = [];

  input.forEach((grezza, indice) => {
    const esito = schema.safeParse(grezza);
    if (!esito.success) {
      errori.push({ indice, messaggio: esito.error.issues[0]?.message ?? "Riga non valida" });
      return;
    }
    const r = esito.data;
    const k = chiave(r.foglio, r.riga);
    if (occupate.has(k)) {
      errori.push({ indice, messaggio: `Riga ${r.riga} del foglio ${r.foglio} già registrata` });
      return;
    }
    if (viste.has(k)) {
      errori.push({ indice, messaggio: `Riga ${r.riga} ripetuta nel modulo` });
      return;
    }
    viste.set(k, indice);
    righe.push(r);
  });

  return errori.length ? { valido: false, errori } : { valido: true, righe };
}

/** Numero di riga da proporre: la prima dopo l'ultima registrata sul foglio più recente. */
export function prossimaRiga(esistenti: readonly RigaEsistente[]): { foglio: number; riga: number } {
  const valide = esistenti.filter((e) => !e.annullato);
  if (valide.length === 0) return { foglio: 1, riga: 1 };
  const foglio = Math.max(...valide.map((e) => e.foglio));
  const riga = Math.max(...valide.filter((e) => e.foglio === foglio).map((e) => e.riga));
  return { foglio, riga: riga + 1 };
}
