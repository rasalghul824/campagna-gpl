/**
 * Correzione ed eliminazione di una tessera (scheda) creata per errore.
 * Le stesse regole le applica il database (migrazione 0009): qui servono
 * per dare subito un messaggio chiaro, il database resta la vera difesa.
 */
import { controllaTarga } from "./targa";
import { motivoValido } from "./premio";

export const NOTA_MAX = 200;

/** Numero prestampato della tessera: vuoto = nessun numero. */
export function leggiNumeroTessera(valore: unknown): { ok: true; numero: number | null } | { ok: false } {
  const testo = typeof valore === "string" ? valore.trim() : "";
  if (!testo) return { ok: true, numero: null };
  if (!/^\d{1,9}$/.test(testo) || Number(testo) === 0) return { ok: false };
  return { ok: true, numero: Number(testo) };
}

export type DatiTessera = { targa: string; numero: number | null; nota: string | null };

export type EsitoCorrezione =
  | { valida: true; dati: DatiTessera; motivo: string; avviso: string | null; cambiaTarga: boolean }
  | { valida: false; errore: string };

/** Controlla il modulo di correzione rispetto a com'è la tessera adesso. */
export function validaCorrezione(
  attuale: DatiTessera,
  input: { targa: unknown; numero: unknown; nota: unknown; motivo: unknown },
): EsitoCorrezione {
  const targa = controllaTarga(typeof input.targa === "string" ? input.targa : "");
  if (!targa.valida) return { valida: false, errore: targa.errore };

  const numero = leggiNumeroTessera(input.numero);
  if (!numero.ok) return { valida: false, errore: "Numero tessera non valido" };

  const nota = (typeof input.nota === "string" ? input.nota : "").trim().replace(/\s+/g, " ") || null;
  if (nota && nota.length > NOTA_MAX) return { valida: false, errore: `Nota troppo lunga (massimo ${NOTA_MAX} caratteri)` };

  const dati: DatiTessera = { targa: targa.targa, numero: numero.numero, nota };
  if (dati.targa === attuale.targa && dati.numero === attuale.numero && dati.nota === (attuale.nota ?? null)) {
    return { valida: false, errore: "Nessuna modifica da salvare" };
  }

  const motivo = motivoValido(input.motivo);
  if (!motivo) return { valida: false, errore: "Scrivi il motivo della correzione (almeno 3 caratteri)" };

  return { valida: true, dati, motivo, avviso: targa.avviso, cambiaTarga: dati.targa !== attuale.targa };
}

/**
 * Per eliminare si deve riscrivere la targa: evita di eliminare la tessera
 * sbagliata con un tocco distratto.
 */
export function confermaEliminazione(targa: string, scritta: unknown): boolean {
  const esito = controllaTarga(typeof scritta === "string" ? scritta : "");
  return esito.valida && esito.targa === targa;
}

/**
 * Chi può correggere o eliminare: il titolare sempre; il resto del personale
 * solo finché la tessera è vuota (nessuna riga e nessun premio, nemmeno annullati).
 */
export function puoModificareTessera(ruolo: "titolare" | "dipendente", righe: number, premi: number): boolean {
  return ruolo === "titolare" || (righe === 0 && premi === 0);
}
